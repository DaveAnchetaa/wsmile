import { headers } from "next/headers"
import { auth } from "@/app/lib/auth"
import { db } from "@/index"
import { and, eq, notExists } from "drizzle-orm"
import { appointmentReminderTemplate, clinicBranch, clinicPatient, clinicAppointment, inventory, inventoryOrder } from "@/db/schema"

export async function DELETE(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user.role !== "admin" || session.user.otp) {
    return Response.json({ error: "Admin access required." }, { status: 403 })
  }
  const value = new URL(request.url).searchParams.get("value")
  if (!value || !/^branch-[a-z0-9-]{1,60}$/.test(value)) {
    return Response.json({ error: "Only custom branches can be deleted." }, { status: 400 })
  }

  const removed = await db.transaction(async tx => {
    const [deleted] = await tx.delete(clinicBranch).where(and(
      eq(clinicBranch.value, value),
      notExists(tx.select({ id: clinicPatient.id }).from(clinicPatient).where(eq(clinicPatient.branch, value))),
      notExists(tx.select({ id: clinicAppointment.id }).from(clinicAppointment).where(eq(clinicAppointment.branch, value))),
      notExists(tx.select({ id: inventory.id }).from(inventory).where(eq(inventory.branch, value))),
      notExists(tx.select({ id: inventoryOrder.id }).from(inventoryOrder).where(eq(inventoryOrder.branch, value))),
    )).returning()
    if (deleted) await tx.delete(appointmentReminderTemplate).where(eq(appointmentReminderTemplate.branch, value))
    return deleted
  })
  if (!removed) {
    const [existing] = await db.select().from(clinicBranch).where(eq(clinicBranch.value, value))
    if (existing) return Response.json({ error: "This branch still has patients, appointments, inventory or orders. Only empty branches can be deleted." }, { status: 409 })
  }
  return Response.json({ success: true })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user.role !== "admin" || session.user.otp) {
    return Response.json({ error: "Admin access required." }, { status: 403 })
  }
  const body = await request.json().catch(() => null)
  const label = typeof body?.label === "string" ? body.label.trim().replace(/\s+/g, " ") : ""
  const slug = label.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  if (!slug || slug.length > 60 || label.length > 60) {
    return Response.json({ error: "Enter a branch name of up to 60 characters." }, { status: 400 })
  }
  const reserved = ["sm", "smbranch", "gateway", "gateway1", "gateway1branch"]
  if (!reserved.includes(slug.replaceAll("-", ""))) {
    const [created] = await db.insert(clinicBranch).values({ value: "branch-" + slug, label }).onConflictDoNothing().returning()
    if (created) return Response.json(created, { status: 201 })
  }
  return Response.json({ error: "This branch already exists." }, { status: 409 })
}
