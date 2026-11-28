"use client"

import Link from "next/link"
import { FormEvent, useState } from "react"
import { ArrowLeft, Loader2, MailCheck } from "lucide-react"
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

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fa] px-5 py-12">
    <section className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm sm:p-10">
      <Link href="/" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900"><ArrowLeft className="size-4" />Back to sign in</Link>
      {submitted ? <>
        <div className="mt-8 flex size-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><MailCheck className="size-6" /></div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-gray-950">Check your email</h1>
        <p className="mt-3 text-sm leading-6 text-gray-600">If an account exists for <span className="font-medium text-gray-900">{email}</span>, we’ll send a password reset link shortly. The link expires after one hour.</p>
        <Button variant="outline" className="mt-7 w-full" onClick={() => setSubmitted(false)}>Try another email</Button>
      </> : <>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight text-gray-950">Forgot your password?</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">Enter the email address on your White Smile account and we’ll send you a secure reset link.</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium text-gray-800">Email address</label>
            <Input id="email" type="email" autoComplete="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-12 rounded-xl bg-gray-50" />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={loading} className="h-12 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/80">{loading ? <><Loader2 className="mr-2 size-4 animate-spin" />Sending…</> : "Send reset link"}</Button>
        </form>
      </>}
    </section>
  </main>
}
