import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../../../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { writeAuditLog } from "../../../audit/write"

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const validStatus = (status: unknown) => status === "ordered" || status === "received" || status === "cancelled"

export async function PATCH(request: NextRequest, context: RouteContext<"/api/admin/inventory/orders/[id]">) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await context.params
    const body = await request.json()
    const { data: current, error: loadError } = await supabaseAdmin.from("inventory_order").select("*").eq("id", id).maybeSingle()
    if (loadError) throw loadError
    if (!current) return fail("Order not found.", 404)
    const quantity = Number(body.quantity)
    const status = body.status
    if (!Number.isInteger(quantity) || quantity < Math.max(1, current.combined_quantity) || !validStatus(status)) return fail("Quantity cannot be less than stock already combined, and status must be valid.")
    const { data, error } = await supabaseAdmin.from("inventory_order").update({ quantity, status, updated_at: new Date().toISOString() }).eq("id", id).select().single()
    if (error) throw error
    await writeAuditLog({ actorId: access.userId, action: "PATCH", resource: "inventory order", recordId: data.id, recordName: data.item_name, branch: data.branch, details: { quantity: data.quantity, status: data.status } })
    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error("Unable to update inventory order", error)
    return fail("Unable to update inventory order.", 500)
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext<"/api/admin/inventory/orders/[id]">) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await context.params
    const { data: order, error: loadError } = await supabaseAdmin.from("inventory_order").select("id, item_name, branch, combined_quantity").eq("id", id).maybeSingle()
    if (loadError) throw loadError
    if (!order) return fail("Order not found.", 404)
    if (order.combined_quantity > 0) return fail("This order has stock already combined. It cannot be deleted.", 409)
    const { error, count } = await supabaseAdmin.from("inventory_order").delete({ count: "exact" }).eq("id", id)
    if (error) throw error
    if (!count) return fail("Inventory order not found.", 404)
    await writeAuditLog({ actorId: access.userId, action: "DELETE", resource: "inventory order", recordId: id, recordName: order?.item_name, branch: order?.branch })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to delete inventory order", error)
    return fail("Unable to delete inventory order.", 500)
  }
}
