import { auth } from "@/app/lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { AdminProfileForm } from "./profile-form"

export default async function AdminProfilePage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  })

  if (!session) {
    redirect("/")
  }

  return (
    <AdminProfileForm
      initialProfile={{
        name: session.user.name ?? "",
        email: session.user.email,
        birthdate: session.user.birthdate ?? "",
        image: session.user.image ?? null,
      }}
    />
  )
}
