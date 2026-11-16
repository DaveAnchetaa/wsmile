import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/app/lib/auth"
import VideoCall from "@/components/video-call"

export default async function PatientCallPage({ params }: { params: Promise<{ dentistId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session || session.user.role !== "patient") redirect("/")
  const { dentistId } = await params
  return <VideoCall patientId={session.user.id} dentistId={dentistId} />
}
