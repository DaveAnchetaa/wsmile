import { auth } from "@/app/lib/auth";
import { supabase } from "@/utils/supabase/client";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
    const { otp } = await req.json()
    const session = await auth.api.getSession({
        headers: await headers()
    })

    if (!session) {
        return NextResponse.json({
            success: false,
            error: "Session not found"
        }, { status: 400 })
    }

    try {
        if (!otp) {
            return NextResponse.json({
                success: false,
                error: "OTP is required"
            }, { status: 400 })
        }

        if (otp.length !== 6) {
            return NextResponse.json({
                success: false,
                error: "OTP must be 6 digits"
            }, { status: 400 })
        }

        if (otp !== session.user.otp) {
            return NextResponse.json({
                success: false,
                message: "Invalid OTP"
            }, { status: 400 })
        }

        if (otp === session.user.otp) {
            const { data, error } = await supabase
                .from("user")
                .update({ otp: null })
                .eq("id", session.user.id)

            if (error) {
                return NextResponse.json({
                    success: false,
                    error: error.message
                }, { status: 400 })
            }

            if (!session.user.emailVerified) {
                const { data, error } = await supabase
                    .from("user")
                    .update({ email_verified: true })
                    .eq("id", session.user.id)

                if (error) {
                    return NextResponse.json({
                        success: false,
                        error: error.message
                    }, { status: 400 })
                }

                return NextResponse.json({
                    success: true,
                    data,
                    message: "OTP verified successfully"
                })
            }

            return NextResponse.json({
                success: true,
                data,
                message: "OTP verified successfully"
            })
        }
    } catch (error) {
        console.log(error)

        return NextResponse.json({
            success: false,
            error
        }, { status: 400 })
    }
}