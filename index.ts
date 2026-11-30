import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from "@/db/schema"

const globalForPostgres = globalThis as typeof globalThis & {
  whiteSmilePostgres?: ReturnType<typeof postgres>
}

const client = globalForPostgres.whiteSmilePostgres ?? postgres(process.env.DATABASE_URL!, {
  prepare: false,
  max: 1,
  idle_timeout: 20,
  connect_timeout: 10,
})

if (process.env.NODE_ENV !== "production") {
  globalForPostgres.whiteSmilePostgres = client
}

export const db = drizzle(client, { schema });
