import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "../lib/auth"
import { ChatMessageNotifier } from "@/components/chat-message-notifier"

export default async function SignupPage({ children }: { children: React.ReactNode }) {
    const session = await auth.api.getSession({
        headers: await headers()
    })

    if (!session) {
        redirect('/')
    }

    if (session.user.role !== 'dentist') {
        notFound()
    }

    if (session.user.otp) {
        redirect('/verification')
    }

    if (process.env.NEXT_PUBLIC_SYSTEM === "development") {
        redirect('/development')
    }

    return <><div>{children}</div><ChatMessageNotifier role="dentist" /></>
}
