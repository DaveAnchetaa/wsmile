import { auth } from "@/app/lib/auth"
import { db } from "@/index"
import { passwordResetRequest } from "@/db/schema"
import { and, eq, gt, isNull } from "drizzle-orm"
import { createHash } from "crypto"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  let body: { token?: unknown; password?: unknown; confirmPassword?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: "This reset link is invalid or expired." }, { status: 400 })
  }

  const { token, password, confirmPassword } = body
  if (typeof token !== "string" || !/^[a-zA-Z0-9_-]{20,100}$/.test(token)) {
    return NextResponse.json({ success: false, message: "This reset link is invalid or expired." }, { status: 400 })
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return NextResponse.json({ success: false, message: "Password must be between 8 and 128 characters." }, { status: 400 })
  }
  if (password !== confirmPassword) {
    return NextResponse.json({ success: false, message: "Passwords do not match." }, { status: 400 })
  }

  const tokenHash = createHash("sha256").update(token).digest("hex")
  const [requestRecord] = await db.select({ id: passwordResetRequest.id })
    .from(passwordResetRequest)
    .where(and(
      eq(passwordResetRequest.tokenHash, tokenHash),
      gt(passwordResetRequest.expiresAt, new Date()),
      isNull(passwordResetRequest.usedAt),
    ))
    .limit(1)

  if (!requestRecord) {
    return NextResponse.json({ success: false, message: "This reset link is invalid or expired." }, { status: 400 })
  }

  try {
    await auth.api.resetPassword({ body: { token, newPassword: password } })
    await db.update(passwordResetRequest)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetRequest.id, requestRecord.id))
    return NextResponse.json({ success: true, message: "Your password has been reset. You can now sign in." })
  } catch (error) {
    console.error("Unable to reset password", error)
    return NextResponse.json({ success: false, message: "This reset link is invalid or expired." }, { status: 400 })
  }
}
