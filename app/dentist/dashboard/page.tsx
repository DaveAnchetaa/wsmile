import { Stethoscope } from "lucide-react"
import { headers } from "next/headers"
import { auth } from "@/app/lib/auth"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { Card } from "@/components/ui/card"

export default async function DentistDashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() })

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10">
      <Card className="w-full max-w-xl gap-6 p-7 sm:p-9">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Stethoscope className="size-7" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-medium text-muted-foreground">WhiteSmile Dental Clinic</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Welcome, {session?.user.name}</h1>
          <p className="mt-3 leading-7 text-muted-foreground">
            Your dentist account is active. The dentist workspace is being prepared; contact your clinic administrator for access to clinic tools.
          </p>
        </div>
        <div><SignOutButton /></div>
      </Card>
    </main>
  )
}
