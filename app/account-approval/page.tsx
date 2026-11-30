import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { CheckCircle2, Clock3, RefreshCw } from "lucide-react"
import { auth } from "@/app/lib/auth"
import { Button } from "@/components/ui/button"
import { SignOutButton } from "@/components/auth/sign-out-button"
import Link from "next/link"

export default async function AccountApprovalPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/signin")
  if (session.user.otp) redirect("/verification")

  if (session.user.role === "admin") redirect("/admin/dashboard")
  if (session.user.role === "dentist") redirect("/dentist/dashboard")
  if (session.user.role === "patient") redirect("/patient/dashboard")

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f1f2] px-5 py-10">
      <section className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#eadfe2] bg-white shadow-[0_24px_80px_-45px_rgba(64,24,39,0.35)]">
        <div className="bg-[#6b1f35] px-7 py-6 text-white sm:px-9">
          <p className="text-sm font-semibold tracking-wide">WHITE SMILE <span className="font-normal text-rose-200">/ ACCOUNT REVIEW</span></p>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight">Your account is awaiting approval</h1>
          <p className="mt-3 text-sm leading-6 text-rose-100">Your sign-up is complete. A clinic administrator will assign the right access before you can continue.</p>
        </div>
        <div className="space-y-5 px-7 py-7 sm:px-9 sm:py-8">
          <div className="flex items-start gap-3 rounded-2xl bg-[#fbf7f8] p-4">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#6b1f35]" />
            <div><p className="text-sm font-medium text-[#291b20]">Signed in as</p><p className="mt-1 break-all text-sm text-[#65585d]">{session.user.email}</p></div>
          </div>
          <div className="flex items-start gap-3">
            <Clock3 className="mt-0.5 size-5 shrink-0 text-[#8a5365]" />
            <p className="text-sm leading-6 text-[#65585d]">No action is needed right now. Once your role is assigned, refresh this page to continue to your account.</p>
          </div>
          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <Button asChild className="h-11 flex-1 rounded-xl bg-[#6b1f35] text-white hover:bg-[#57202f]"><Link href="/"><RefreshCw className="mr-2 size-4" />Check approval status</Link></Button>
            <SignOutButton />
          </div>
        </div>
      </section>
    </main>
  )
}
