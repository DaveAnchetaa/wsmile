import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { writeAuditLog } from "../../audit/write"

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const statusForStock = (stock: number) => stock === 0 ? "out_of_stock" : stock < 20 ? "low_stock" : "in_stock"

export async function PATCH(request: NextRequest, context: RouteContext<"/api/admin/inventory/[id]">) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await context.params
    const body = await request.json()
    const name = typeof body.name === "string" ? body.name.trim() : ""
    const category = typeof body.category === "string" ? body.category.trim() : ""
    const sku = typeof body.sku === "string" ? body.sku.trim() : ""
    const stockUnit = typeof body.stock_unit === "string" ? body.stock_unit.trim() : ""
    const stock = Number(body.stock)
    if (!name || !category || !sku || !stockUnit || !Number.isInteger(stock) || stock < 0) return fail("Enter valid item details.")
    const { data, error } = await supabaseAdmin.from("inventory").update({ name, category, sku, stock, stock_unit: stockUnit, status: statusForStock(stock), updated_at: new Date().toISOString() }).eq("id", id).select().maybeSingle()
    if (error?.code === "23505") return fail("That SKU already exists in this branch.", 409)
    if (error) throw error
    if (!data) return fail("Inventory item not found.", 404)
    await writeAuditLog({ actorId: access.userId, action: "PATCH", resource: "inventory item", recordId: data.id, recordName: data.name, branch: data.branch, details: { sku: data.sku, stock: data.stock } })
    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error("Unable to update inventory item", error)
    return fail("Unable to update inventory item.", 500)
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext<"/api/admin/inventory/[id]">) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await context.params
    const { data: item, error: itemError } = await supabaseAdmin.from("inventory").select("id, name, branch").eq("id", id).maybeSingle()
    if (itemError) throw itemError
    const { error, count } = await supabaseAdmin.from("inventory").delete({ count: "exact" }).eq("id", id)
    if (error) throw error
    if (!count) return fail("Inventory item not found.", 404)
    await writeAuditLog({ actorId: access.userId, action: "DELETE", resource: "inventory item", recordId: id, recordName: item?.name, branch: item?.branch })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to delete inventory item", error)
    return fail("Unable to delete inventory item.", 500)
  }
}
