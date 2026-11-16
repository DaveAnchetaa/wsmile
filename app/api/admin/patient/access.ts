import { auth } from "@/app/lib/auth"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

export async function requirePatientAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) {
    return { denied: NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 }) }
  }
  if (session.user.role !== "admin") {
    return { denied: NextResponse.json({ success: false, error: "Forbidden." }, { status: 403 }) }
  }
  return { userId: session.user.id }
}
