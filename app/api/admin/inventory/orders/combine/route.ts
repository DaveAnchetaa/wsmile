import { validBranch } from "@/app/lib/branches-server"
import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../../../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { writeAuditLog } from "../../../audit/write"

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

export async function POST(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const body = await request.json()
    const quantity = Number(body.quantity)
    if (typeof body.orderId !== "string" || !await validBranch(body.branch) || !Number.isInteger(quantity) || quantity < 1) return fail("Choose a destination branch and valid quantity.")
    const { data: order, error: orderError } = await supabaseAdmin.from("inventory_order").select("*").eq("id", body.orderId).maybeSingle()
    if (orderError) throw orderError
    if (!order || order.status !== "received" || !order.sku) return fail("Only received orders with a catalog SKU can be combined.", 409)
    if (quantity > order.quantity - order.combined_quantity) return fail("Quantity exceeds the uncombined order balance.", 409)
    const { data: item, error: itemError } = await supabaseAdmin.from("inventory").select("id,stock").eq("sku", order.sku).eq("branch", body.branch).maybeSingle()
    if (itemError) throw itemError
    if (!item) return fail("Create this catalog item at the destination branch before combining stock.", 404)
    const nextStock = item.stock + quantity
    const { data: updatedItem, error: stockError } = await supabaseAdmin.from("inventory").update({ stock: nextStock, status: nextStock === 0 ? "out_of_stock" : nextStock < 20 ? "low_stock" : "in_stock", updated_at: new Date().toISOString() }).eq("id", item.id).eq("stock", item.stock).select().maybeSingle()
    if (stockError) throw stockError
    if (!updatedItem) return fail("Stock changed during this update. Refresh and try again.", 409)
    const combined = order.combined_quantity + quantity
    const { data: updatedOrder, error: updateError } = await supabaseAdmin.from("inventory_order").update({ combined_quantity: combined, updated_at: new Date().toISOString() }).eq("id", order.id).eq("combined_quantity", order.combined_quantity).select().maybeSingle()
    if (updateError || !updatedOrder) {
      await supabaseAdmin.from("inventory").update({ stock: item.stock, status: item.stock === 0 ? "out_of_stock" : item.stock < 20 ? "low_stock" : "in_stock" }).eq("id", item.id).eq("stock", nextStock)
      if (updateError) throw updateError
      return fail("Order changed during this update. Stock was rolled back; refresh and try again.", 409)
    }
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "inventory stock", recordId: updatedItem.id, recordName: order.item_name, branch: body.branch, details: { addedQuantity: quantity, resultingStock: updatedItem.stock, orderId: order.id } })
    return NextResponse.json({ success: true, order: updatedOrder, inventory: updatedItem })
  } catch (error) {
    console.error("Unable to combine inventory order", error)
    return fail("Unable to combine inventory order.", 500)
  }
}
