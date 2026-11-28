import { supabaseAdmin } from "@/utils/supabase/server"

export type AuditAction = "POST" | "PUT" | "PATCH" | "DELETE"

export async function writeAuditLog(input: {
  actorId: string
  action: AuditAction
  resource: string
  recordId?: string | null
  recordName?: string | null
  branch?: string | null
  details?: Record<string, unknown>
}) {
  const status = input.action === "DELETE" ? "critical" : input.action === "PATCH" || input.action === "PUT" ? "warning" : "normal"
  const actionLabel = input.action === "POST" ? "Added" : input.action === "DELETE" ? "Deleted" : "Updated"
  const { error } = await supabaseAdmin.from("audit_logs").insert({
    performed_by: input.actorId,
    action: `${actionLabel} ${input.resource}`,
    resource: input.resource,
    record_id: input.recordId ?? null,
    record_name: input.recordName ?? null,
    branch: input.branch ?? null,
    status,
    details: input.details ?? {},
  })
  if (error) {
    console.error("Unable to write audit log", { action: input.action, resource: input.resource, error })
    throw new Error("The change succeeded but its audit record could not be saved.")
  }
}
