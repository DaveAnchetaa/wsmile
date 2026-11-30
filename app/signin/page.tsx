import { SigninForm } from "@/components/auth/signin-form"
import { auth } from "@/app/lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

export default async function SigninPage() {
  const session = await auth.api.getSession({ headers: await headers() })

  if (session?.user.otp) redirect("/verification")
  if (session?.user.role === "admin") redirect("/admin/dashboard")
  if (session?.user.role === "dentist") redirect("/dentist/dashboard")
  if (session?.user.role === "patient") redirect("/patient/dashboard")
  if (session) redirect("/account-approval")
  if (process.env.NEXT_PUBLIC_SYSTEM === "development") redirect("/development")

  return <SigninForm />
}
