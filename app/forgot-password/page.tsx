"use client"

import Link from "next/link"
import { FormEvent, useState } from "react"
import { ArrowLeft, LockKeyhole, Loader2, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || "Unable to submit your request.")
      setSubmitted(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to submit your request.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f1f2] px-4 py-8 sm:px-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-[#eadfe2] bg-white shadow-[0_24px_80px_-45px_rgba(64,24,39,0.35)] md:min-h-[560px] md:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative flex flex-col justify-between overflow-hidden bg-[#6b1f35] p-7 text-white sm:p-10">
          <div className="relative z-10">
            <Link href="/signin" className="inline-flex items-center gap-2 rounded-md text-sm text-rose-100 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"><ArrowLeft className="size-4" />Back to sign in</Link>
            <p className="mt-12 text-sm font-semibold tracking-wide text-rose-100">WHITE SMILE <span className="font-normal text-rose-200">/ ACCOUNT CARE</span></p>
            <h1 className="mt-5 max-w-sm text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">A secure way back into your account.</h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-rose-100/90">We’ll send a private reset link to the email address connected to your profile.</p>
          </div>
          <div className="relative z-10 mt-12 flex items-start gap-3 border-t border-white/20 pt-5 text-sm leading-6 text-rose-100">
            <LockKeyhole className="mt-1 size-4 shrink-0" />
            <p>The link expires after one hour and can only be used once.</p>
          </div>
          <div aria-hidden="true" className="absolute -bottom-24 -right-24 size-72 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -bottom-12 -right-12 size-48 rounded-full border border-white/10" />
        </aside>

        <section className="flex flex-col justify-center p-7 sm:p-12">
          {submitted ? <>
            <div className="flex size-11 items-center justify-center rounded-full bg-[#f6ecef] text-[#6b1f35]"><MailCheck className="size-5" /></div>
            <p className="mt-7 text-xs font-semibold tracking-[0.16em] text-[#8a5365]">REQUEST RECEIVED</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#291b20]">Check your inbox</h2>
            <p className="mt-3 text-sm leading-6 text-[#65585d]">If an account exists for <span className="font-medium text-[#291b20]">{email}</span>, we’ll send a password reset link shortly. It expires after one hour.</p>
            <Button variant="outline" className="mt-8 h-11 w-full border-[#eadfe2] text-[#6b1f35] hover:bg-[#fbf7f8]" onClick={() => setSubmitted(false)}>Try another email</Button>
          </> : <>
            <div className="flex size-11 items-center justify-center rounded-full bg-[#f6ecef] text-[#6b1f35]"><LockKeyhole className="size-5" /></div>
            <p className="mt-7 text-xs font-semibold tracking-[0.16em] text-[#8a5365]">PASSWORD RESET</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#291b20]">Forgot your password?</h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-[#65585d]">Enter your account email and we’ll send a link to set a new password.</p>
            <form onSubmit={submit} className="mt-8 space-y-5">
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-medium text-[#3f3036]">Email address</label>
                <Input id="email" type="email" autoComplete="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-12 rounded-xl border-[#e8dfe2] bg-[#fcfafb] px-4 focus-visible:border-[#8a5365] focus-visible:ring-[#8a5365]/20" />
              </div>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
              <Button type="submit" disabled={loading} className="h-12 w-full rounded-xl bg-[#6b1f35] font-medium text-white hover:bg-[#57202f]">
                {loading ? <><Loader2 className="mr-2 size-4 animate-spin" />Sending link…</> : "Send reset link"}
              </Button>
            </form>
            <p className="mt-7 text-xs leading-5 text-[#887980]">For your privacy, we’ll show the same confirmation whether or not that email has an account.</p>
          </>}
        </section>
      </div>
    </main>
  )
}
