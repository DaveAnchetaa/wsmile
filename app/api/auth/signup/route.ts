import { auth } from "@/app/lib/auth";
import { EmailTemplate } from "@/components/resend/signup";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from 'resend';
import crypto from "crypto"

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: NextRequest) {
    const { name, email, password, birthdate, privacyNoticeAccepted, termsAccepted } = await req.json()
    const otp = crypto.randomInt(100000, 999999).toString()

    try {
        if (!name || !email || !password || !birthdate || privacyNoticeAccepted !== true || termsAccepted !== true) {
            return NextResponse.json({
                success: false,
                message: "Complete all fields and accept the Privacy Notice and Terms & Conditions to continue."
            }, { status: 400 })
        }

        await auth.api.signUpEmail({
            body: {
                name,
                email,
                password,
                birthdate,
                otp,
                privacyNoticeVersion: "2026-10-06",
                privacyNoticeAcceptedAt: new Date(),
                termsVersion: "draft-2026-11-13-v2",
                termsAcceptedAt: new Date(),
            }
        })

        const { data, error } = await resend.emails.send({
            from: 'White Smile <noreply@whitesmile2000.com>',
            to: email,
            subject: "Your White Smile Verification Code",
            react: EmailTemplate({ firstName: name, otp }),
        });

        if (error) {
            console.log(error)
            return Response.json({ error }, { status: 500 });
        }

        return NextResponse.json({
            success: true
        }, { status: 200 })
    } catch (error: any) {
        console.log(error)

        const databaseCode = error?.code ?? error?.cause?.code
        if (databaseCode === "53300") {
            return NextResponse.json({
                success: false,
                message: "Sign-up is temporarily unavailable because the database is at capacity. Please try again shortly.",
            }, { status: 503 })
        }

        const message =
            error?.message?.toLowerCase().includes("exists") ||
                error?.message?.toLowerCase().includes("another")
                ? "User already exists"
                : "Unable to sign up";

        return NextResponse.json({
            success: false,
            message
        }, { status: 400 })
    }
}
