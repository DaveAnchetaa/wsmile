import { NextResponse } from "next/server"
import { requirePatientAdmin } from "../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"

export async function GET() {
  const access = await requirePatientAdmin()
  if ("denied" in access) return access.denied

  try {
    const { data: logs, error } = await supabaseAdmin.from("audit_logs")
      .select("id, performed_by, action, resource, record_id, record_name, branch, status, details, created_at")
      .order("created_at", { ascending: false }).limit(5000)
    if (error) throw error
    const actorIds = [...new Set((logs ?? []).flatMap(log => log.performed_by ? [log.performed_by] : []))]
    const { data: actors, error: actorError } = actorIds.length
      ? await supabaseAdmin.from("user").select("id, name, image, role").in("id", actorIds)
      : { data: [], error: null }
    if (actorError) throw actorError
    const actorById = new Map((actors ?? []).map(actor => [actor.id, actor]))
    const entries = (logs ?? []).map(log => {
      const actor = log.performed_by ? actorById.get(log.performed_by) : null
      return {
        id: log.id,
        action: log.action,
        resource: log.resource,
        record_id: log.record_id,
        branch: log.branch,
        status: log.status,
        details: log.details,
        created_at: log.created_at,
        admin: { id: actor?.id ?? "deleted-user", name: actor?.name ?? "Deleted user", image: actor?.image ?? null, role: actor?.role ?? "unknown", email: "" },
        user: log.record_name ? { name: log.record_name } : null,
      }
    })
    return NextResponse.json({ success: true, entries })
  } catch (error) {
    console.error("Unable to load audit logs", error)
    return NextResponse.json({ success: false, error: "Unable to load audit logs." }, { status: 500 })
  }
}
