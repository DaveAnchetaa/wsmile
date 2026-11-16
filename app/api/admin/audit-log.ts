import { randomUUID } from "crypto"
import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"

export async function logAdminAction(action: string, patientId: string | null = null) {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user.id) {
      console.error("Unable to write admin audit log: no authenticated user")
      return
    }

    const { error } = await supabaseAdmin.from("audit").insert({
      id: `log-${randomUUID().split("-")[0]}`,
      performed_by: session.user.id,
      patient_id: patientId,
      action,
    })
    if (error) console.error("Unable to write admin audit log", error)
  } catch (error) {
    console.error("Unable to write admin audit log", error)
  }
}
