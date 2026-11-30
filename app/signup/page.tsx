import { SignupForm } from "@/components/auth/signup-form"
import { auth } from "../lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

export default async function SignupPage() {
  const session = await auth.api.getSession({
    headers: await headers()
  })

  if (session) {
    if (session.user.otp) redirect('/verification')
    if (session.user.role === "admin") redirect('/admin/dashboard')
    if (session.user.role === "dentist") redirect('/dentist/dashboard')
    if (session.user.role === "patient") redirect('/patient/dashboard')
    redirect('/account-approval')
  }

  return (
    <div>
      <SignupForm />
    </div>
  )
}
