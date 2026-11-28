"use client"

import { useState } from "react"
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSlot,
} from "@/components/ui/input-otp"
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
        <div className="min-h-screen w-full flex items-center justify-center bg-white px-4">
            <form className="w-full max-w-sm rounded-2xl bg-neutral-100 p-8 sm:p-10" onSubmit={handleVerification}>
                <h1 className="text-center text-3xl font-bold text-neutral-900 leading-tight">
                    Two-Factor
                    <br />
                    Authentication
                </h1>

                <p className="mt-4 text-center text-neutral-500 text-[15px] leading-relaxed">
                    Please enter the 6-digit code sent to your mobile device to verify
                    your identity.
                </p>

                <div className="mt-8 flex justify-center">
                    <InputOTP maxLength={6} value={code} onChange={(value) => setCode(value)} pattern={REGEXP_ONLY_DIGITS}>
                        <InputOTPGroup>
                            <InputOTPSlot index={0} />
                            <InputOTPSlot index={1} />
                            <InputOTPSlot index={2} />
                            <InputOTPSlot index={3} />
                            <InputOTPSlot index={4} />
                            <InputOTPSlot index={5} />
                        </InputOTPGroup>
                    </InputOTP>
                </div>

                <Button
                    type="submit"
                    disabled={!isComplete || isLoading}
                    className="mt-8 w-full rounded-lg bg-primary hover:bg-primary/80 disabled:opacity-60 py-3.5 text-primary-foreground font-semibold text-[15px]"
                >
                    {isLoading ? <Loader2 className="animate-spin w-4 h-2"/> : <span>Verify &amp; Continue</span>}
                </Button>
            </form>
        </div>
    )
}