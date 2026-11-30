import { buildApp } from "./app";
import { startPaydayScheduler } from "./payday";

try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local is optional; environment may come from the shell instead.
}

const port = Number(process.env.API_PORT ?? 3001);
if (!Number.isSafeInteger(port) || port <= 0) {
  process.stderr.write("API_PORT must be a valid port number.\n");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  process.stderr.write(
    "DATABASE_URL is required. Example:\n" +
      '  DATABASE_URL=postgresql://raycreatives@localhost:5432/pesapopote pnpm api:dev\n',
  );
  process.exit(1);
}

const app = buildApp();
try {
  const address = await app.listen({ port, host: "0.0.0.0" });
  process.stdout.write(`pesapopote-api listening on ${address}\n`);
  startPaydayScheduler();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`pesapopote-api failed to start: ${message}\n`);
  process.exit(1);
}
