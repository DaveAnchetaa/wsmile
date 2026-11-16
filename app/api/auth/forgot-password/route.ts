import { auth } from "@/app/lib/auth"
import { NextRequest, NextResponse } from "next/server"

const genericResponse = {
  success: true,
  message: "If an account exists for that email, a password reset link will be sent shortly.",
}

export async function POST(request: NextRequest) {
  let email: unknown
  try {
    ({ email } = await request.json())
  } catch {
    return NextResponse.json({ success: false, message: "Enter a valid email address." }, { status: 400 })
  }

  if (typeof email !== "string" || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return NextResponse.json({ success: false, message: "Enter a valid email address." }, { status: 400 })
  }

  try {
    const baseUrl = process.env.BETTER_AUTH_URL
    if (!baseUrl) throw new Error("BETTER_AUTH_URL is not configured")

    await auth.api.requestPasswordReset({
      body: {
        email: email.trim().toLowerCase(),
        redirectTo: new URL("/reset-password", baseUrl).toString(),
      },
    })
  } catch (error) {
    // Keep the response indistinguishable for existing and non-existing accounts.
    console.error("Password reset request could not be completed", error)
  }

  return NextResponse.json(genericResponse)
}
