"use client"

import { useState } from "react"
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSlot,
} from "@/components/ui/input-otp"
import { BrandMark } from "@/components/brand-mark"
import { Button } from "@/components/ui/button"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import { UseAuthStore } from "../state/use-auth-store"
import { Loader2 } from "lucide-react"

export default function TwoFactorAuth() {
    const { handleEmailVerification, isLoading } = UseAuthStore()
    const [code, setCode] = useState("")
    const isComplete = code.length === 6

    const handleVerification = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        handleEmailVerification(code)
    }

    return (
        <main className="flex min-h-dvh items-center justify-center bg-white px-5 py-10 text-neutral-900 [color-scheme:only_light] [--foreground:#171717] [--primary:#681d35] [--primary-foreground:#fff] [--ring:#8c344c]">
            <form className="w-full max-w-[22rem] text-center" onSubmit={handleVerification}>
                <BrandMark className="mx-auto mb-6 size-14" />
                <h1 className="text-2xl font-bold tracking-tight">
                    Two-factor authentication
                </h1>
                <p id="code-help" className="mt-2 text-sm leading-6 text-neutral-600">
                    Enter the 6-digit code we sent to your email.
                </p>

                <InputOTP
                    aria-label="Verification code"
                    aria-describedby="code-help"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={setCode}
                    pattern={REGEXP_ONLY_DIGITS}
                    containerClassName="mt-7 w-full"
                >
                    <InputOTPGroup className="grid w-full grid-cols-6 gap-2">
                        {Array.from({ length: 6 }, (_, index) => (
                            <InputOTPSlot
                                key={index}
                                index={index}
                                className="h-14 w-full rounded-lg border border-neutral-300 bg-white text-xl font-semibold tabular-nums text-neutral-900 data-[active=true]:ring-ring/20 dark:bg-white"
                            />
                        ))}
                    </InputOTPGroup>
                </InputOTP>

                <Button
                    type="submit"
                    disabled={!isComplete || isLoading}
                    className="mt-6 h-12 w-full bg-primary text-base font-semibold text-white hover:bg-[#53172a] disabled:bg-neutral-100 disabled:text-neutral-600 disabled:opacity-100"
                >
                    {isLoading && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                    {isLoading ? "Verifying…" : "Verify and continue"}
                </Button>
            </form>
        </main>
    )
}
