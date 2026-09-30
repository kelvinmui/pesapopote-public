import type { FastifyReply } from "fastify";

export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "LOCKED"
  | "INSUFFICIENT"
  | "CONFLICT"
  | "UNAVAILABLE";

export function sendError(
  reply: FastifyReply,
  status: number,
  code: ErrorCode,
  message: string,
) {
  return reply.status(status).send({ error: { code, message } });
}

export function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
