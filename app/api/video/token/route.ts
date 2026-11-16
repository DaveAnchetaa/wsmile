import { AccessToken } from "livekit-server-sdk"
import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Sign in to join this call." }, { status: 401 })
  if (session.user.role !== "dentist" && session.user.role !== "patient") {
    return NextResponse.json({ error: "Only dentists and patients can join calls." }, { status: 403 })
  }

  const parsedBody = await request.json().catch(() => ({})) as unknown
  const body = typeof parsedBody === "object" && parsedBody !== null
    ? parsedBody as { patientId?: unknown; dentistId?: unknown }
    : {}
  const requestedPatientId = typeof body.patientId === "string" ? body.patientId : ""
  const requestedDentistId = typeof body.dentistId === "string" ? body.dentistId : ""
  const patientId = session.user.role === "patient" ? session.user.id : requestedPatientId
  const doctorId = session.user.role === "dentist" ? session.user.id : requestedDentistId
  if (!patientId) return NextResponse.json({ error: "A patient is required." }, { status: 400 })
  if (!doctorId) return NextResponse.json({ error: "Choose a dentist for this call." }, { status: 400 })

  const { data: appointment, error: appointmentError } = await supabaseAdmin.from("appointment")
    .select("id").eq("patient_id", patientId).eq("doctor", doctorId).limit(1).maybeSingle()
  if (appointmentError) {
    console.error("Unable to verify video call appointment access", appointmentError)
    return NextResponse.json({ error: "Unable to verify this appointment." }, { status: 500 })
  }
  if (!appointment) {
    const { data: conversation, error: conversationError } = await supabaseAdmin.from("chat_conversation")
      .select("id").eq("doctor_id", doctorId).eq("patient_id", patientId).maybeSingle()
    if (conversationError) {
      console.error("Unable to verify video call conversation access", conversationError)
      return NextResponse.json({ error: "Unable to verify this chat." }, { status: 500 })
    }
    if (!conversation) return NextResponse.json({ error: "This dentist-patient chat does not allow video calls." }, { status: 403 })
  }

  const url = process.env.LIVEKIT_URL
  const apiKey = process.env.LIVEKIT_API_KEY
  const apiSecret = process.env.LIVEKIT_API_SECRET
  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json({ error: "Video calling is not configured yet. Add the LiveKit server settings." }, { status: 503 })
  }

  const room = `dental-${doctorId}-${patientId}`
  const token = new AccessToken(apiKey, apiSecret, {
    identity: session.user.id,
    name: session.user.name ?? (session.user.role === "dentist" ? "Dentist" : "Patient"),
    ttl: "2h",
  })
  token.addGrant({ roomJoin: true, room, canPublish: true, canSubscribe: true, canPublishData: true })
  return NextResponse.json({ token: await token.toJwt(), url, room })
}
