import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "@/app/lib/auth"
import { AdminUsers } from "./users"

export default async function AdminUsersPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/")
  if (session.user.role !== "admin") notFound()

  return <AdminUsers />
}
