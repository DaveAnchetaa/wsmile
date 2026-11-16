import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "@/app/lib/auth"
import { ChatMessageNotifier } from "@/components/chat-message-notifier"

export default async function PatientLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session) redirect("/")

  if (session.user.role !== 'patient') {
    notFound()
  }

  if (session.user.otp) redirect("/verification")

  if (process.env.NEXT_PUBLIC_SYSTEM === "development") redirect("/development")

  return <>{children}<ChatMessageNotifier role="patient" /></>
}
