import { randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { writeAuditLog } from "../../audit/write"

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const validBranch = (value: unknown): value is "sm" | "gateway" => value === "sm" || value === "gateway"
type InventoryCatalogRow = { name: string; sku: string; category: string; stock_unit: string; branch: string }

export async function GET() {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const [{ data: orders, error: orderError }, { data: stock, error: stockError }] = await Promise.all([
      supabaseAdmin.from("inventory_order").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("inventory").select("name,sku,category,stock_unit,branch").order("name").returns<InventoryCatalogRow[]>(),
    ])
    if (orderError) throw orderError
    if (stockError) throw stockError
    const grouped = new Map<string, { name: string; sku: string; category: string; stock_unit: string; branches: string[] }>()
    for (const item of stock ?? []) {
      const option = grouped.get(item.sku) ?? { name: item.name, sku: item.sku, category: item.category, stock_unit: item.stock_unit, branches: [] }
      if (!option.branches.includes(item.branch)) option.branches.push(item.branch)
      grouped.set(item.sku, option)
    }
    return NextResponse.json({ success: true, data: orders ?? [], inventory: [...grouped.values()] })
  } catch (error) {
    console.error("Unable to load inventory orders", error)
    return fail("Unable to load inventory orders.", 500)
  }
}

export async function POST(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const body = await request.json()
    const sku = typeof body.sku === "string" ? body.sku.trim() : ""
    const quantity = Number(body.quantity)
    const branch = body.branch
    if (!sku || !Number.isInteger(quantity) || quantity < 1 || !validBranch(branch)) return fail("Choose an item, branch, and valid quantity.")
    const { data: item, error: itemError } = await supabaseAdmin.from("inventory").select("name,sku").eq("sku", sku).eq("branch", branch).maybeSingle()
    if (itemError) throw itemError
    if (!item) return fail("That item is not available in the selected branch.", 404)
    const { data, error } = await supabaseAdmin.from("inventory_order").insert({ id: `order-${randomUUID()}`, item_name: item.name, sku, quantity, status: "ordered", branch, combined_quantity: 0 }).select().single()
    if (error) throw error
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "inventory order", recordId: data.id, recordName: data.item_name, branch: data.branch, details: { quantity: data.quantity, sku: data.sku } })
    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    console.error("Unable to create inventory order", error)
    return fail("Unable to create inventory order.", 500)
  }
}
