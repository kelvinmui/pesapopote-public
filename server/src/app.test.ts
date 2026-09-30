import { beforeAll, describe, expect, it } from "vitest";

import { buildApp } from "./app";
import { clearSessionsForTests } from "./auth";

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
