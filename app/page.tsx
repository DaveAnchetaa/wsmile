import { SigninForm } from "@/components/auth/signin-form"
import { auth } from "./lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

export default async function SignupPage() {
  const session = await auth.api.getSession({
    headers: await headers()
  })

  if (session) {
    if (session.user.otp) redirect('/verification')
    if (session?.user.role === "admin") {
      redirect('/admin/dashboard')
    } else if (session?.user.role === "dentist") {
      redirect('/dentist/dashboard')
    } else if (session?.user.role === "patient") {
      redirect('/patient/dashboard')
    } else {
      redirect('/account-approval')
    }
  }

  if (process.env.NEXT_PUBLIC_SYSTEM === "development") {
    redirect('/development')
  }

  return (
    <div>
      <SigninForm />
    </div>
  )
}
