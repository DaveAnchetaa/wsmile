import { and, eq } from "drizzle-orm"
import { headers } from "next/headers"
import { auth } from "@/app/lib/auth"
import { db } from "@/index"
import { dentalCondition as conditions } from "@/db/schema"
import { customCondition } from "@/lib/dental/chart-options"

async function handle(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user.role !== "admin" || session.user.otp) {
    return Response.json({ error: "Admin access required." }, { status: 403 })
  }
  const body = request.method === "GET" ? null : await request.json().catch(() => null)
  if (request.method === "PUT") {
    // Import each browser's old palette without reviving deleted conditions.
    if (!Array.isArray(body?.keys) || body.keys.length > 500) {
      return Response.json({ error: "Invalid saved conditions." }, { status: 400 })
    }
    const rows = (body.keys as unknown[]).map(customCondition).filter(item => item !== null)
      .map(item => ({ labelKey: item.label.toLowerCase(), key: item.key }))
    if (rows.length) await db.insert(conditions).values(rows).onConflictDoNothing()
  } else if (request.method !== "GET") {
    const item = customCondition(body?.key)
    if (!item) return Response.json({ error: "Choose a valid custom condition." }, { status: 400 })
    const labelKey = item.label.toLowerCase()
    if (request.method === "POST") {
      const [added] = await db.insert(conditions).values({ labelKey, key: item.key })
        .onConflictDoUpdate({
          target: conditions.labelKey,
          set: { key: item.key, active: true },
          setWhere: eq(conditions.active, false),
        }).returning()
      if (!added) return Response.json({ error: "That condition already exists." }, { status: 409 })
    } else {
      await db.update(conditions).set({ active: false })
        .where(and(eq(conditions.labelKey, labelKey), eq(conditions.key, item.key)))
    }
  }
  const rows = await db.select({ key: conditions.key }).from(conditions)
    .where(eq(conditions.active, true)).orderBy(conditions.labelKey)
  return Response.json({ keys: rows.map(row => row.key) }, { headers: { "Cache-Control": "private, no-store" } })
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
