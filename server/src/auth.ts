import { randomUUID } from "node:crypto";

/**
 * Development-only phone OTP + opaque sessions.
 *
 * Suitable for the UI milestone only: sessions live in process memory (a
 * restart signs everyone out) and the OTP code is a shared dev value gated by
 * ALLOW_DEV_OTP. Production needs persistent sessions and a real OTP sender.
 */

type Session = { userId: string; createdAt: number };

const sessions = new Map<string, Session>();

export function normalizePhone(input: string): string {
  const digits = input.trim().replace(/[\s\-()]/g, "");
  let e164: string;
  if (/^\+/.test(digits)) {
    e164 = digits;
  } else if (/^0\d{9}$/.test(digits)) {
    e164 = `+254${digits.slice(1)}`;
  } else if (/^254\d{9}$/.test(digits)) {
    e164 = `+${digits}`;
  } else {
    throw new Error(
      "Enter a valid phone number, for example 0712 345 678 or +254712345678.",
    );
  }
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) {
    throw new Error(
      "Enter a valid phone number, for example 0712 345 678 or +254712345678.",
    );
  }
  return e164;
}

export function readDevOtp(
  env: Record<string, string | undefined> = process.env,
): { enabled: boolean; code: string } {
  const enabled = (env.ALLOW_DEV_OTP ?? "true") !== "false";
  return { enabled, code: env.DEV_OTP_CODE ?? "123456" };
}

export function createSession(userId: string): string {
  const token = randomUUID();
  sessions.set(token, { userId, createdAt: Date.now() });
  return token;
}

export function resolveSessionUserId(
  authorization: string | undefined,
): string | null {
  if (!authorization) {
    return null;
  }
  const match = /^Bearer (.+)$/.exec(authorization.trim());
  if (!match?.[1]) {
    return null;
  }
  return sessions.get(match[1])?.userId ?? null;
}

/** Test hook: isolate API tests from each other when needed. */
export function clearSessionsForTests(): void {
  sessions.clear();
}
