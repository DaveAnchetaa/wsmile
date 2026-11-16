import { auth } from "@/app/lib/auth";
import { supabaseAdmin } from "@/utils/supabase/server";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto"
import { Resend } from "resend";
import { EmailTemplate } from "@/components/resend/signin";

const resend = new Resend(process.env.RESEND_API_KEY);
const OTP_BYPASS_EMAILS = new Set(["admin@test.com", "dentist@test.com", "patient@test.com"])

export async function POST(req: NextRequest) {
    const { email, password } = await req.json()
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : ""
    const skipOtp = OTP_BYPASS_EMAILS.has(normalizedEmail)

    try {
        await auth.api.signInEmail({
            body: {
                email: normalizedEmail,
                password
            }
        })

        if (skipOtp) {
            const { error } = await supabaseAdmin
                .from("user")
                .update({ otp: null })
                .eq("email", normalizedEmail)
            if (error) throw error
            return NextResponse.json({ success: true }, { status: 200 })
        }

        const otp = crypto.randomInt(100000, 999999).toString()
        const { error: otpError } = await supabaseAdmin
            .from("user")
            .update({ otp })
            .eq("email", normalizedEmail)
        if (otpError) throw otpError

        const { data: session, error: sessionError } = await supabaseAdmin
            .from("user")
            .select("name")
            .eq("email", normalizedEmail)
            .single()
        if (sessionError) throw sessionError

        const { error } = await resend.emails.send({
            from: 'White Smile <noreply@whitesmile2000.com>',
            to: normalizedEmail,
            subject: "Your White Smile Verification Code",
            react: EmailTemplate({ firstName: session?.name, otp }),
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
