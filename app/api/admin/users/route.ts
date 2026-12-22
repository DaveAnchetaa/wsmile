import { auth } from "@/app/lib/auth"
import { db } from "@/index"
import { session as sessions, user } from "@/db/schema"
import { and, asc, eq, isNotNull, isNull, ne, or } from "drizzle-orm"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { writeAuditLog } from "../audit/write"

const allowedRoles = new Set(["dentist", "admin"])

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session || session.user.otp) return null
  return session.user.role === "admin" ? session : null
}

export async function GET() {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const users = await db
    .select({ id: user.id, name: user.name, email: user.email, image: user.image, role: user.role, createdAt: user.createdAt })
    .from(user)
    .orderBy(asc(user.name))

  return NextResponse.json({ users, currentUserId: session.user.id })
}

export async function PATCH(request: NextRequest) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  let body: { userId?: unknown; role?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }

  const { userId, role } = body ?? {}
  if (typeof userId !== "string" || (role !== null && (typeof role !== "string" || !allowedRoles.has(role)))) {
    return NextResponse.json({ error: "Choose a valid user and role" }, { status: 400 })
  }
  if (body.userId === session.user.id && body.role !== "admin") {
    return NextResponse.json({ error: "You cannot remove your own admin access" }, { status: 400 })
  }

  const updatedUser = await db.transaction(async (tx) => {
    const [updated] = await tx.update(user)
      .set({ role, updatedAt: new Date() })
      .where(and(eq(user.id, userId), role === null ? isNotNull(user.role) : or(ne(user.role, role), isNull(user.role))))
      .returning({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt })
    if (updated && role === null) {
      await tx.delete(sessions).where(eq(sessions.userId, userId))
    }
    return updated
  })

  if (!updatedUser) {
    const [existingUser] = await db.select({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt }).from(user).where(eq(user.id, userId)).limit(1)
    if (!existingUser) return NextResponse.json({ error: "User not found" }, { status: 404 })
    return NextResponse.json({ user: existingUser })
  }

  await writeAuditLog({ actorId: session.user.id, action: "PATCH", resource: "staff role", recordId: updatedUser.id, recordName: updatedUser.name, details: { role: updatedUser.role } })

  return NextResponse.json({ user: updatedUser })
}
