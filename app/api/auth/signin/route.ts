import { auth } from "@/app/lib/auth";
import { user } from "@/db/schema"
import { db } from "@/index"
import { eq } from "drizzle-orm"
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto"
import { Resend } from "resend";
import { EmailTemplate } from "@/components/resend/signin";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: NextRequest) {
    const { email, password } = await req.json()
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : ""

    try {
        const account = await auth.api.signInEmail({
            body: {
                email: normalizedEmail,
                password
            }
        })

        const skipOtp = account.user.role === "admin" &&
            account.user.email.toLowerCase() === "admin@whitesmile.com"
        const otp = skipOtp ? null : crypto.randomInt(100000, 1000000).toString()
        const [recipient] = await db.update(user)
            .set({ otp })
            .where(eq(user.id, account.user.id))
            .returning({ name: user.name, email: user.email })
        if (!recipient) throw new Error("Account unavailable")
        if (otp === null) return NextResponse.json({ success: true })

        const { error } = await resend.emails.send({
            from: 'White Smile <noreply@whitesmile2000.com>',
            to: recipient.email,
            subject: "Your White Smile Verification Code",
            react: EmailTemplate({ firstName: recipient.name, otp }),
        });

        if (error) {
            console.log(error)
            return Response.json({ error }, { status: 500 });
        }

        return NextResponse.json({
            success: true
        }, { status: 200 })
    } catch (error: any) {
        const message =
            error?.message?.toLowerCase().includes("invalid") ||
                error?.message?.toLowerCase().includes("credentials")
                ? "Invalid email or password."
                : "Unable to sign in";

        return NextResponse.json({
            success: false,
            message
        }, { status: 400 })
    }
}
