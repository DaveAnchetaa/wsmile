"use client"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2Icon, Eye, EyeOff } from "lucide-react"
import Image from "next/image"
import React, { useEffect, useState } from "react"
import StackIcon from "tech-stack-icons"
import { UseAuthStore } from "@/app/state/use-auth-store"
import Link from "next/link"
import { BrandMark } from "@/components/brand-mark"

const lightThemeClasses = "[--background:#ffffff] [--foreground:#171717] [--card:#ffffff] [--card-foreground:#171717] [--popover:#ffffff] [--popover-foreground:#171717] [--primary:oklch(0.43_0.14_15)] [--primary-foreground:oklch(0.985_0_0)] [--secondary:#f4f4f5] [--secondary-foreground:#27272a] [--muted:#f4f4f5] [--muted-foreground:#71717a] [--accent:oklch(0.96_0.025_15)] [--accent-foreground:oklch(0.36_0.13_15)] [--destructive:oklch(0.43_0.14_15)] [--border:#e4e4e7] [--input:#e4e4e7] [--ring:oklch(0.52_0.14_15)]"

export function SigninForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const {
    signInWithGoogle,
    handleSignInValidation,
    isAuthenticating,
    isAuthenticatingGoogle,
  } = UseAuthStore()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [googleError, setGoogleError] = useState(false)

  useEffect(() => {
    setGoogleError(new URLSearchParams(window.location.search).get("error") === "signup_disabled")
  }, [])

  const busy = isAuthenticating || isAuthenticatingGoogle

  const handleSignInForm = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    handleSignInValidation(email, password)
  }

  return (
    <div className={cn(`min-h-screen bg-white text-gray-900 ${lightThemeClasses} grid lg:grid-cols-2`, className)} {...props}>
      <div className="relative hidden lg:block">
        <div className="relative h-full w-full overflow-hidden">
          <Image
            src="/ws.jpg"
            alt="White Smile dental clinic"
            fill
            priority
            className="object-fill"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/80 via-black/20 to-transparent" />

          <div className="absolute bottom-10 left-10 right-10">
            <BrandMark className="mb-4 size-11 rounded-xl shadow-lg" />
            <span className="text-2xl font-bold tracking-wide text-white">
              White<span className="text-primary">Smile</span>
            </span>
            <p className="text-white/80 text-sm mt-2 max-w-xs">
              Modern clinical care, effortless practice management for every
              patient who walks through your door.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-semibold text-gray-900">
            Let&apos;s sign you in
          </h1>
          <p className="text-sm text-gray-400 mt-2">Sign in to your account</p>
          {googleError && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">No account was found for that Google email. Sign up first, then try again.</p>}

          <form onSubmit={handleSignInForm} className="auth-form mt-8 flex flex-col gap-5">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-900 mb-2"
              >
                Email
              </label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your email address"
                autoComplete="email"
                maxLength={320}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl border border-gray-200 bg-white px-4 text-gray-900 placeholder:text-gray-400 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-900 mb-2"
              >
                Password
              </label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 rounded-xl border border-gray-200 bg-white px-4 pr-11 text-gray-900 placeholder:text-gray-400 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-4 top-1/2 -translate-y-1/2 rounded text-gray-400 hover:text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <a
                href="/forgot-password"
                className="text-sm font-medium text-primary hover:text-primary/80"
              >
                Forgot Password?
              </a>
            </div>

            <div className="flex items-center gap-3 mt-2">
              <span className="text-sm text-gray-400 shrink-0">Or Sign With</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => signInWithGoogle("sign-in")}
              disabled={busy}
              className="w-full h-12 rounded-xl border-gray-200 font-medium text-gray-700 shadow-none"
            >
              {isAuthenticatingGoogle ? (
                <Loader2Icon className="animate-spin" />
              ) : (
                <span className="flex items-center gap-2">
                  <StackIcon name="google" className="w-4 h-4" />
                  Continue With Google
                </span>
              )}
            </Button>

            <p className="text-center text-sm text-gray-600 mt-1">
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="font-medium text-primary hover:text-primary/80">
                Sign up
              </Link>
            </p>

            <Button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-primary hover:bg-primary/80 text-primary-foreground font-medium mt-1"
            >
              {isAuthenticating ? <Loader2Icon className="animate-spin" /> : "Sign In"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
