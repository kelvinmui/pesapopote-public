import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { readServerEnv } from "@/src/server/config/env";

import * as schema from "./schema";

let connection: ReturnType<typeof postgres> | undefined;
let database: ReturnType<typeof drizzle<typeof schema>> | undefined;

export function getDatabase() {
  if (database) {
    return database;
  }

  const { DATABASE_URL } = readServerEnv();
  if (!DATABASE_URL) {
    throw new Error("DATABASE_URL is required to connect to PostgreSQL");
  }

  connection = postgres(DATABASE_URL, { max: 5, prepare: false });
  database = drizzle(connection, { schema });
  return database;
}

export async function closeDatabase(): Promise<void> {
  if (connection) {
    await connection.end();
    connection = undefined;
    database = undefined;
  }
}
