"use client"

import Link from "next/link"
import { FormEvent, useEffect, useState } from "react"
import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function ResetPasswordPage() {
  const [token, setToken] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const resetToken = new URLSearchParams(window.location.search).get("token") ?? ""
    setToken(resetToken)
    if (resetToken) window.history.replaceState({}, "", "/reset-password")
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || "Unable to reset your password.")
      setDone(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to reset your password.")
    } finally {
      setLoading(false)
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fa] px-5 py-12">
    <section className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm sm:p-10">
      <Link href="/" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900"><ArrowLeft className="size-4" />Back to sign in</Link>
      {done ? <>
        <div className="mt-8 flex size-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><ShieldCheck className="size-6" /></div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-gray-950">Password updated</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">Your password has been reset. Other active sessions have been signed out.</p>
        <Link href="/" className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80">Continue to sign in</Link>
      </> : !token ? <>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight text-gray-950">Reset link unavailable</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">This link is missing or invalid. Request a fresh reset link to continue.</p>
        <Link href="/forgot-password" className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80">Request another link</Link>
      </> : <>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight text-gray-950">Choose a new password</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">Use at least 8 characters. This link can only be used once.</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-gray-800">New password</label>
            <Input id="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your new password" className="h-12 rounded-xl bg-gray-50" />
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-2 block text-sm font-medium text-gray-800">Confirm new password</label>
            <Input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Re-enter your new password" className="h-12 rounded-xl bg-gray-50" />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={loading} className="h-12 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/80">{loading ? <><Loader2 className="mr-2 size-4 animate-spin" />Updating…</> : "Reset password"}</Button>
        </form>
      </>}
    </section>
  </main>
}
