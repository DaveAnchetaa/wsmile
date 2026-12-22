import "server-only"
import { db } from "@/index"
import { clinicBranch } from "@/db/schema"
import { ADMIN_BRANCHES } from "./admin-branch"
import { eq } from "drizzle-orm"

export async function listBranches() {
  const custom = await db.select().from(clinicBranch).orderBy(clinicBranch.label)
  return [...ADMIN_BRANCHES, ...custom]
}

export async function validBranch(value: unknown) {
  if (typeof value !== "string") return false
  if (ADMIN_BRANCHES.some(item => item.value === value)) return true
  if (!/^branch-[a-z0-9-]{1,60}$/.test(value)) return false
  const [match] = await db.select().from(clinicBranch).where(eq(clinicBranch.value, value))
  return !!match
}
