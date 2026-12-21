"use client"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { ChevronDownIcon, Loader2Icon, Eye, EyeOff } from "lucide-react"
import Image from "next/image"
import React, { useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import StackIcon from "tech-stack-icons"
import { UseAuthStore } from "@/app/state/use-auth-store"
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover"
import { Calendar } from "../ui/calendar"
import { BrandMark } from "@/components/brand-mark"

const lightThemeClasses = "[--background:#ffffff] [--foreground:#171717] [--card:#ffffff] [--card-foreground:#171717] [--popover:#ffffff] [--popover-foreground:#171717] [--primary:oklch(0.43_0.14_15)] [--primary-foreground:oklch(0.985_0_0)] [--secondary:#f4f4f5] [--secondary-foreground:#27272a] [--muted:#f4f4f5] [--muted-foreground:#71717a] [--accent:oklch(0.96_0.025_15)] [--accent-foreground:oklch(0.36_0.13_15)] [--destructive:oklch(0.43_0.14_15)] [--border:#e4e4e7] [--input:#e4e4e7] [--ring:oklch(0.52_0.14_15)]"

const consentClasses = "mt-0.5 cursor-pointer border-zinc-400 bg-white data-checked:bg-white data-checked:text-primary"

export function SignupForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const {
    signInWithGoogle,
    handleSignUpValidation,
    isAuthenticating,
    isAuthenticatingGoogle,
  } = UseAuthStore()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [birthdate, setBirthdate] = useState<Date | undefined>(undefined)
  const [showPassword, setShowPassword] = useState(false)
  const [privacyNoticeAccepted, setPrivacyNoticeAccepted] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const today = new Date()

  const busy = isAuthenticating || isAuthenticatingGoogle

  const handleSignUp = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    handleSignUpValidation(name, email, password, birthdate ?? "", privacyNoticeAccepted, termsAccepted)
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
              Create your account and bring modern, effortless practice
              management to your clinic.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-semibold text-gray-900">
            Create your account
          </h1>
          <p className="text-sm text-gray-400 mt-2">
            Set up your White Smile profile
          </p>

          <form onSubmit={handleSignUp} className="auth-form mt-8 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label
                  htmlFor="name"
                  className="block text-sm font-medium text-gray-900 mb-2"
                >
                  Name
                </label>
                <Input
                  id="name"
                  type="text"
                  placeholder="John Doe"
                  autoComplete="name"
                  maxLength={100}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-12 rounded-xl border border-gray-200 bg-white px-4 text-gray-900 placeholder:text-gray-400 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20"
                />
              </div>

              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-900 mb-2">
                  Birthdate
                </label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      data-empty={!birthdate}
                      aria-label="Birthdate"
                      className="w-full h-12 justify-between rounded-xl border border-gray-200 bg-white px-4 font-normal text-left text-gray-900 shadow-none hover:bg-gray-50 data-[empty=true]:text-gray-400"
                    >
                      {birthdate ? format(birthdate, "PPP") : <span>Select date</span>}
                      <ChevronDownIcon className="size-4 text-gray-400" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className={`w-auto bg-white p-0 text-gray-900 ${lightThemeClasses}`} align="start">
                    <Calendar
                      className="!bg-white !text-gray-900"
                      mode="single"
                      selected={birthdate}
                      onSelect={(date) => setBirthdate(date)}
                      defaultMonth={birthdate ?? new Date(today.getFullYear() - 18, today.getMonth(), 1)}
                      captionLayout="dropdown"
                      startMonth={new Date(today.getFullYear() - 120, 0)}
                      endMonth={today}
                      disabled={{ after: today }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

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
                  placeholder="Create a password"
                  autoComplete="new-password"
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

            <label className="flex items-start gap-3 text-sm leading-5 text-gray-600">
              <Checkbox
                checked={privacyNoticeAccepted}
                onCheckedChange={(checked) => setPrivacyNoticeAccepted(checked === true)}
                required
                className={consentClasses}
              />
              <span>I have read the <Link href="/privacy" className="font-medium text-primary underline">Privacy Notice</Link> and understand how White Smile handles my personal and dental health information.</span>
            </label>

            <label className="flex items-start gap-3 text-sm leading-5 text-gray-600">
              <Checkbox
                checked={termsAccepted}
                onCheckedChange={(checked) => setTermsAccepted(checked === true)}
                required
                className={consentClasses}
              />
              <span>I have read and agree to the <Link href="/terms" className="font-medium text-primary underline">Terms &amp; Conditions</Link>.</span>
            </label>

            <Button
              type="submit"
              disabled={busy || !birthdate || !privacyNoticeAccepted || !termsAccepted}
              className="w-full h-12 rounded-xl bg-primary hover:bg-primary/80 text-primary-foreground font-medium mt-1"
            >
              {isAuthenticating ? <Loader2Icon className="animate-spin" /> : "Sign up"}
            </Button>

            <div className="flex items-center gap-3 mt-1">
              <span className="text-sm text-gray-400 shrink-0">Or Sign With</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => signInWithGoogle("sign-up")}
              disabled={busy || !privacyNoticeAccepted || !termsAccepted}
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
              Already have an account?{" "}
              <Link href="/" className="font-medium text-primary hover:text-primary/80">
                Sign in
              </Link>
            </p>
          </form>

          <p className="text-center text-xs text-gray-400 mt-6">You can ask to access, correct, or request deletion of your information through the clinic.</p>
        </div>
      </div>
    </div>
  )
}
