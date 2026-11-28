import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../../../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"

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
    const { data: order, error: loadError } = await supabaseAdmin.from("inventory_order").select("combined_quantity").eq("id", id).maybeSingle()
    if (loadError) throw loadError
    if (!order) return fail("Order not found.", 404)
    if (order.combined_quantity > 0) return fail("This order has stock already combined. It cannot be deleted.", 409)
    const { error } = await supabaseAdmin.from("inventory_order").delete().eq("id", id)
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to delete inventory order", error)
    return fail("Unable to delete inventory order.", 500)
  }
}
