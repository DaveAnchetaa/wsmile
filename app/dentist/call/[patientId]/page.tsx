import VideoCall from "@/components/video-call"

export default async function DentistCallPage({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId } = await params
  return <VideoCall patientId={patientId} />
}
