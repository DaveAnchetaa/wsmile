import { auth } from "@/app/lib/auth"
import { user } from "@/db/schema"
import { db } from "@/index"
import { and, eq } from "drizzle-orm"
import { NextResponse } from "next/server"

function failure(status: number, message: string) {
    return NextResponse.json({ success: false, message }, { status })
}

export async function POST(req: Request) {
    try {
        const session = await auth.api.getSession({ headers: req.headers })
        if (!session) {
            return failure(401, "Your session has expired. Sign in again to get a new code.")
        }

        const body = await req.json().catch(() => null)
        const otp = typeof body?.otp === "string" ? body.otp.trim() : ""
        if (!/^[0-9]{6}$/.test(otp)) {
            return failure(400, "Enter the 6-digit code from your email.")
        }

        // Only the current code for the signed-in user can be consumed, once.
        const [verified] = await db.update(user)
            .set({ otp: null, emailVerified: true })
            .where(and(eq(user.id, session.user.id), eq(user.otp, otp)))
            .returning({ id: user.id })

        if (!verified) {
            return failure(400, "That code is invalid or already used. Check your latest email.")
        }
        return NextResponse.json({ success: true, message: "Email verified successfully." })
    } catch (error) {
        // Database error messages may contain the submitted code.
        console.error("Email verification failed", error instanceof Error ? error.name : "Unknown error")
        return failure(500, "Unable to verify your code right now. Please try again.")
    }
}
