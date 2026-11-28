import { randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { writeAuditLog } from "../audit/write"

const validBranch = (value: unknown): value is "sm" | "gateway" => value === "sm" || value === "gateway"
const responseError = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const statusForStock = (stock: number) => stock === 0 ? "out_of_stock" : stock < 20 ? "low_stock" : "in_stock"

export async function GET(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const branch = request.nextUrl.searchParams.get("branch")
    if (!validBranch(branch)) return responseError("Choose a valid branch.")
    const [{ data, error }, { count, error: orderError }] = await Promise.all([
      supabaseAdmin.from("inventory").select("*").eq("branch", branch).order("name"),
      supabaseAdmin.from("inventory_order").select("id", { count: "exact", head: true }).eq("branch", branch).eq("status", "ordered"),
    ])
    if (error) throw error
    if (orderError) throw orderError
    return NextResponse.json({ success: true, data: data ?? [], pendingOrders: count ?? 0 })
  } catch (error) {
    console.error("Unable to load inventory", error)
    return responseError("Unable to load inventory.", 500)
  }
}

export async function POST(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const body = await request.json()
    const name = typeof body.name === "string" ? body.name.trim() : ""
    const category = typeof body.category === "string" ? body.category.trim() : ""
    const sku = typeof body.sku === "string" ? body.sku.trim() : ""
    const stockUnit = typeof body.stock_unit === "string" ? body.stock_unit.trim() : ""
    const stock = Number(body.stock)
    if (!name || !category || !sku || !stockUnit || !Number.isInteger(stock) || stock < 0 || !validBranch(body.branch)) return responseError("Enter valid item details and branch.")
    const { data, error } = await supabaseAdmin.from("inventory").insert({
      id: `inventory-${randomUUID()}`, name, category, sku, stock, stock_unit: stockUnit,
      price: "0", status: statusForStock(stock), branch: body.branch,
    }).select().single()
    if (error?.code === "23505") return responseError("That SKU already exists in this branch.", 409)
    if (error) throw error
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "inventory item", recordId: data.id, recordName: data.name, branch: data.branch, details: { sku: data.sku, stock: data.stock } })
    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    console.error("Unable to create inventory item", error)
    return responseError("Unable to create inventory item.", 500)
  }
}
