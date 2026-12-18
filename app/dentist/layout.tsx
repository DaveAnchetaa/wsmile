import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "@/app/lib/auth"

export default async function DentistLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session) redirect("/signin")
  if (session.user.role !== "dentist") {
    if (session.user.role === "admin") redirect("/admin/dashboard")
    if (session.user.role === "patient") redirect("/patient/dashboard")
    notFound()
  }

  return children
}
