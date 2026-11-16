import { auth } from "@/app/lib/auth"
import { db } from "@/index"
import { user } from "@/db/schema"
import { audit } from "@/db/schema"
import { randomUUID } from "crypto"
import { and, asc, eq, ne } from "drizzle-orm"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"

const allowedRoles = new Set(["patient", "dentist", "admin"])

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  return session.user.role === "admin" ? session : null
}

export async function GET() {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const users = await db
    .select({ id: user.id, name: user.name, email: user.email, image: user.image, role: user.role, createdAt: user.createdAt })
    .from(user)
    .orderBy(asc(user.name))

  return NextResponse.json({ users })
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

  if (typeof body.userId !== "string" || typeof body.role !== "string" || !allowedRoles.has(body.role)) {
    return NextResponse.json({ error: "Choose a valid user and role" }, { status: 400 })
  }
  if (body.userId === session.user.id && body.role !== "admin") {
    return NextResponse.json({ error: "You cannot remove your own admin access" }, { status: 400 })
  }

  const [updatedUser] = await db
    .update(user)
    .set({ role: body.role, updatedAt: new Date() })
    .where(and(eq(user.id, body.userId), ne(user.role, body.role)))
    .returning({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt })

  if (updatedUser) {
    await db.insert(audit).values({
      id: `log-${randomUUID().slice(0, 8)}`,
      performedBy: session.user.id,
      patientId: body.userId,
      action: `Changed ${updatedUser.name}'s role to ${body.role}`,
    })
  }

  if (!updatedUser) {
    const [existingUser] = await db.select({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt }).from(user).where(eq(user.id, body.userId)).limit(1)
    if (!existingUser) return NextResponse.json({ error: "User not found" }, { status: 404 })
    return NextResponse.json({ user: existingUser })
  }

  return NextResponse.json({ user: updatedUser })
}
