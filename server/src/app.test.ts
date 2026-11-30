import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { getDatabase } from "../../src/server/db/client";
import { activities, pots, savingsRules, users } from "../../src/server/db/schema";
import { TESTNET_DEPLOYMENT } from "../../src/server/stellar/testnet";
import { buildApp, depositToPot } from "./app";
import { clearSessionsForTests } from "./auth";
import { runPaydayRules, walletBalanceMinor } from "./payday";

// DB-backed acceptance tests. They run when DATABASE_URL is set and skip
// cleanly otherwise (e.g. dependency-free `pnpm test` runs).
// Money-movement suites submit real Testnet transactions, so they additionally
// require the custodial demo-wallet env (see .env.example).
const RUN_DB_TESTS = Boolean(process.env.DATABASE_URL);
const RUN_LIVE_TESTS =
  RUN_DB_TESTS &&
  Boolean(process.env.WALLET_ENCRYPTION_KEY) &&
  Boolean(process.env.DEMO_FUNDER_SECRET);

const app = buildApp();

beforeAll(async () => {
  clearSessionsForTests();
  await app.ready();
});

function uniquePhone(): string {
  const suffix = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  return `+254700${suffix}`;
}

async function signUp(phone?: string, firstName = "Test") {
  const resolvedPhone = phone ?? uniquePhone();
  await app.inject({
    method: "POST",
    url: "/v1/auth/otp/request",
    payload: { phone: resolvedPhone },
  });
  const verify = await app.inject({
    method: "POST",
    url: "/v1/auth/otp/verify",
    payload: { phone: resolvedPhone, code: "123456", firstName },
  });
  expect(verify.statusCode).toBe(200);
  const body = verify.json() as { token: string; user: { id: string } };
  return { phone: resolvedPhone, token: body.token, userId: body.user.id };
}

function auth(token: string) {
  return { authorization: `Bearer ${token}` };
}

describe.skipIf(!RUN_LIVE_TESTS)("auth", () => {
  it("rejects a wrong OTP code", async () => {
    const phone = uniquePhone();
    await app.inject({ method: "POST", url: "/v1/auth/otp/request", payload: { phone } });
    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/otp/verify",
      payload: { phone, code: "000000", firstName: "Wrong" },
    });
    expect(response.statusCode).toBe(401);
  });

  it("returns the profile for a signed-in user", async () => {
    const { token } = await signUp();
    const me = await app.inject({ method: "GET", url: "/v1/me", headers: auth(token) });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ firstName: "Test" });
  });

  it("rejects unauthenticated pot reads", async () => {
    const response = await app.inject({ method: "GET", url: "/v1/pots" });
    expect(response.statusCode).toBe(401);
  });
});

describe.skipIf(!RUN_LIVE_TESTS)("flexible pot acceptance (spec §53)", () => {
  it("creates, funds KES 10,000, withdraws KES 2,000, leaves KES 8,000", async () => {
    const { token } = await signUp();
    const created = await app.inject({
      method: "POST",
      url: "/v1/pots",
      headers: auth(token),
      payload: { name: "Holiday", type: "FLEXIBLE" },
    });
    expect(created.statusCode).toBe(201);
    const potId = (created.json() as { pot: { id: string } }).pot.id;

    const deposit = await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/deposits`,
      headers: { ...auth(token), "x-idempotency-key": `dep-${potId}` },
      payload: { amount: "10000" },
    });
    expect(deposit.statusCode).toBe(200);
    expect(deposit.json()).toMatchObject({ pot: { balanceMinor: "1000000" } });

    // Duplicate submission with the same idempotency key must not double-credit.
    const duplicate = await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/deposits`,
      headers: { ...auth(token), "x-idempotency-key": `dep-${potId}` },
      payload: { amount: "10000" },
    });
    expect(duplicate.statusCode).toBe(200);

    const withdrawal = await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/withdrawals`,
      headers: auth(token),
      payload: { amount: "2000" },
    });
    expect(withdrawal.statusCode).toBe(200);
    expect(withdrawal.json()).toMatchObject({ pot: { balanceMinor: "800000" } });

    const detail = await app.inject({
      method: "GET",
      url: `/v1/pots/${potId}`,
      headers: auth(token),
    });
    expect((detail.json() as { pot: { balanceMinor: string } }).pot.balanceMinor).toBe("800000");

    // Spec §57: Transaction Details names the network, hash and contract.
    const feed = await app.inject({ method: "GET", url: "/v1/activity", headers: auth(token) });
    const withdrawn = (feed.json() as { activities: { id: string; type: string }[] }).activities.find(
      (entry) => entry.type === "WITHDRAWAL",
    );
    const txDetail = await app.inject({
      method: "GET",
      url: `/v1/activity/${withdrawn?.id}`,
      headers: auth(token),
    });
    expect(txDetail.json()).toMatchObject({
      stellar: {
        network: "TESTNET",
        transactionHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        contractId: TESTNET_DEPLOYMENT.potEngineContractId,
      },
    });
  });
});

describe.skipIf(!RUN_LIVE_TESTS)("target pot acceptance (spec §54)", () => {
  it("shows KES 30,000 / KES 150,000 at 20%", async () => {
    const { token } = await signUp();
    const created = await app.inject({
      method: "POST",
      url: "/v1/pots",
      headers: auth(token),
      payload: { name: "New Laptop", type: "TARGET", targetAmount: "150000" },
    });
    expect(created.statusCode).toBe(201);
    const potId = (created.json() as { pot: { id: string } }).pot.id;

    await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/deposits`,
      headers: auth(token),
      payload: { amount: "30000" },
    });
    const detail = await app.inject({
      method: "GET",
      url: `/v1/pots/${potId}`,
      headers: auth(token),
    });
    expect(detail.json()).toMatchObject({
      pot: { balanceMinor: "3000000", progress: 20, remainingMinor: "12000000" },
    });
  });
});

describe.skipIf(!RUN_LIVE_TESTS)("locked pot acceptance (spec §55)", () => {
  it("funds, rejects early withdrawal server-side, and audits the attempt", async () => {
    const { token } = await signUp();
    const created = await app.inject({
      method: "POST",
      url: "/v1/pots",
      headers: auth(token),
      payload: { name: "School Fees 2027", type: "LOCKED", unlockDate: "2027-06-01" },
    });
    expect(created.statusCode).toBe(201);
    const potId = (created.json() as { pot: { id: string } }).pot.id;

    await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/deposits`,
      headers: auth(token),
      payload: { amount: "5000" },
    });
    const blocked = await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/withdrawals`,
      headers: auth(token),
      payload: { amount: "1000" },
    });
    expect(blocked.statusCode).toBe(423);
    expect(blocked.json()).toMatchObject({ error: { code: "LOCKED" } });

    const detail = await app.inject({
      method: "GET",
      url: `/v1/pots/${potId}`,
      headers: auth(token),
    });
    const body = detail.json() as {
      pot: { balanceMinor: string };
      recentActivity: { type: string }[];
    };
    expect(body.pot.balanceMinor).toBe("500000");
    expect(body.recentActivity.map((entry) => entry.type)).toContain("WITHDRAWAL_BLOCKED");

    // Get past the server's pre-check (its database copy now says "unlocked")
    // so the contract itself has to refuse. That refusal is audited too.
    await getDatabase().update(pots).set({ unlockAt: new Date("2020-01-01T00:00:00Z") }).where(eq(pots.id, potId));
    const refused = await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/withdrawals`,
      headers: auth(token),
      payload: { amount: "1000" },
    });
    expect(refused.statusCode).toBe(423);
    expect(refused.json()).toMatchObject({ error: { code: "LOCKED" } });
    const after = await app.inject({ method: "GET", url: `/v1/pots/${potId}`, headers: auth(token) });
    const afterBody = after.json() as { pot: { balanceMinor: string }; recentActivity: { type: string }[] };
    expect(afterBody.pot.balanceMinor).toBe("500000");
    expect(afterBody.recentActivity.filter((entry) => entry.type === "WITHDRAWAL_BLOCKED")).toHaveLength(2);
  });
});

describe.skipIf(!RUN_LIVE_TESTS)("programmable savings acceptance (spec §56)", () => {
  it("allocates 10% of KES 20,000 (KES 2,000) to the Emergency Fund", async () => {
    const { token } = await signUp();
    const headers = auth(token);
    const emergency = await app.inject({
      method: "POST",
      url: "/v1/pots",
      headers,
      payload: { name: "Emergency Fund", type: "FLEXIBLE" },
    });
    const laptop = await app.inject({
      method: "POST",
      url: "/v1/pots",
      headers,
      payload: { name: "Laptop", type: "TARGET", targetAmount: "150000" },
    });
    const emergencyId = (emergency.json() as { pot: { id: string } }).pot.id;
    const laptopId = (laptop.json() as { pot: { id: string } }).pot.id;

    const rule = await app.inject({
      method: "POST",
      url: "/v1/rules",
      headers,
      payload: { percentageBps: 1000, destinationPotId: emergencyId },
    });
    expect(rule.statusCode).toBe(201);

    const deposit = await app.inject({
      method: "POST",
      url: `/v1/pots/${laptopId}/deposits`,
      headers,
      payload: { amount: "20000" },
    });
    expect(deposit.statusCode).toBe(200);
    expect(deposit.json()).toMatchObject({
      pot: { balanceMinor: "1800000" },
      destinationPot: { balanceMinor: "200000" },
      allocationMinor: "200000",
    });

    const activity = await app.inject({ method: "GET", url: "/v1/activity", headers });
    const entries = (activity.json() as { activities: { type: string; amountMinor: string | null }[] }).activities;
    const auto = entries.find((entry) => entry.type === "AUTO_ALLOCATION");
    expect(auto?.amountMinor).toBe("200000");
  });
});

describe.skipIf(!RUN_LIVE_TESTS)("payday deposit on Testnet", () => {
  it("moves the amount once through the real deposit path and reports it in insights", async () => {
    const db = getDatabase();
    const { token, userId } = await signUp(undefined, "Payday");
    const headers = auth(token);

    const createPot = async (name: string) => {
      const response = await app.inject({ method: "POST", url: "/v1/pots", headers, payload: { name, type: "FLEXIBLE" } });
      expect(response.statusCode).toBe(201);
      return (response.json() as { pot: { id: string } }).pot.id;
    };
    const rentId = await createPot("Rent");
    const emergencyId = await createPot("Emergency Fund");
    // 10% Autopilot split to Emergency Fund: the contract applies it to payday deposits too.
    const percentage = await app.inject({
      method: "POST",
      url: "/v1/rules",
      headers,
      payload: { percentageBps: 1000, destinationPotId: emergencyId },
    });
    expect(percentage.statusCode).toBe(201);

    const createPayday = (amount: string) =>
      app.inject({
        method: "POST",
        url: "/v1/rules",
        headers,
        payload: { kind: "PAYDAY", amount, dayOfMonth: 28, destinationPotId: rentId },
      });
    expect((await createPayday("1500")).statusCode).toBe(201);
    // More than the demo wallet holds: must be skipped, never attempted.
    expect((await createPayday("900000000")).statusCode).toBe(201);
    // Whatever today is, both rules are due on the 28th of an unclaimed month.
    await db.update(savingsRules).set({ lastRunMonth: null }).where(eq(savingsRules.userId, userId));

    // Real wallet read and real deposit for this user only; every other
    // payday rule in the database looks unfunded and is left untouched.
    const deps = {
      balanceOf: async (id: string) => (id === userId ? walletBalanceMinor(id) : 0n),
      deposit: depositToPot,
    };
    const before = await walletBalanceMinor(userId);
    const first = await runPaydayRules(new Date("2031-03-28T09:00:00+03:00"), deps);
    expect(first.deposited).toBe(1);
    const second = await runPaydayRules(new Date("2031-03-28T10:00:00+03:00"), deps);
    expect(second.deposited).toBe(0);
    expect(before - (await walletBalanceMinor(userId))).toBe(150_000n);

    const feed = await db
      .select()
      .from(activities)
      .where(and(eq(activities.userId, userId), eq(activities.status, "COMPLETED")));
    const moved = feed
      .filter((row) => row.amountMinor !== null)
      .map((row) => [row.type, row.potId, row.amountMinor]);
    expect(moved).toHaveLength(2);
    expect(moved).toContainEqual(["PAYDAY_DEPOSIT", rentId, 135_000n]);
    expect(moved).toContainEqual(["AUTO_ALLOCATION", emergencyId, 15_000n]);

    const potList = await app.inject({ method: "GET", url: "/v1/pots", headers });
    const balances = Object.fromEntries(
      (potList.json() as { pots: { id: string; balanceMinor: string }[] }).pots.map((pot) => [pot.id, pot.balanceMinor]),
    );
    expect(balances).toEqual({ [rentId]: "135000", [emergencyId]: "15000" });

    const insights = await app.inject({ method: "GET", url: "/v1/insights", headers });
    expect(insights.json()).toMatchObject({
      totalBalanceMinor: "150000",
      autoSavedThisMonthMinor: "150000",
      streakWeeks: 1,
    });

    // Leave no test payday rules behind for the real scheduler to pick up.
    await db.delete(users).where(eq(users.id, userId));
  });
});

describe.skipIf(!RUN_LIVE_TESTS)("authorization", () => {
  it("does not let another user read or fund a pot", async () => {
    const first = await signUp();
    const second = await signUp();
    const created = await app.inject({
      method: "POST",
      url: "/v1/pots",
      headers: auth(first.token),
      payload: { name: "Private", type: "FLEXIBLE" },
    });
    const potId = (created.json() as { pot: { id: string } }).pot.id;

    const read = await app.inject({
      method: "GET",
      url: `/v1/pots/${potId}`,
      headers: auth(second.token),
    });
    expect(read.statusCode).toBe(404);

    const fund = await app.inject({
      method: "POST",
      url: `/v1/pots/${potId}/deposits`,
      headers: auth(second.token),
      payload: { amount: "100" },
    });
    expect(fund.statusCode).toBe(404);
  });
});
