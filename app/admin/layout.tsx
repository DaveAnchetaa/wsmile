import { BranchProvider } from "@/app/lib/branch-provider"
import { listBranches } from "@/app/lib/branches-server"
import { SigninForm } from "@/components/auth/signin-form"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "../lib/auth"

export default async function SignupPage({ children }: { children: React.ReactNode }) {
    const session = await auth.api.getSession({
        headers: await headers()
    })

    if (!session) {
        redirect('/')
    }

    if (session.user.role !== 'admin') {
        notFound()
    }

    if (session.user.otp) {
        redirect('/verification')
    }

    if (process.env.NEXT_PUBLIC_SYSTEM === "development") {
        redirect('/development')
    }

    return (
        <BranchProvider branches={await listBranches()}>
            {children}
        </BranchProvider>
    )
}
