import { headers } from "next/headers"
import { auth } from "@/app/lib/auth"
import { db } from "@/index"
import { clinicBranch } from "@/db/schema"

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
