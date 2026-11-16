import { randomUUID } from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/utils/supabase/client"
import { logAdminAction } from "@/app/api/admin/audit-log"

const statuses = ["ordered", "received", "cancelled"]
const branches = ["sm", "gateway"]

const normalize = (body: Record<string, unknown>) => ({
  sku: typeof body.sku === "string" ? body.sku.trim().toUpperCase() : "",
  quantity: Number(body.quantity),
  status: typeof body.status === "string" ? body.status.trim().toLowerCase() : "ordered",
  branch: typeof body.branch === "string" && body.branch.trim() ? body.branch.trim() : null,
  combined_quantity: Number(body.combined_quantity ?? 0),
})

const valid = (order: ReturnType<typeof normalize>) => Boolean(
  order.sku && Number.isInteger(order.quantity) && order.quantity > 0 && Number.isInteger(order.combined_quantity) && order.combined_quantity >= 0 && order.combined_quantity <= order.quantity && statuses.includes(order.status),
)

const inventoryStatus = (stock: number) => stock === 0 ? "out_of_stock" : stock < 20 ? "low_stock" : "in_stock"

const findInventoryItem = async (sku: string) => {
  const { data, error } = await supabase.from("inventory").select("name, sku").eq("sku", sku).limit(1).maybeSingle()
  return { data, error }
}

export async function GET(request: NextRequest) {
  const branch = request.nextUrl.searchParams.get("branch")?.trim()
  let query = supabase.from("inventory_order").select("*").order("created_at", { ascending: false })
  if (branch) query = query.eq("branch", branch)
  const { data, error } = await query
  if (error) return NextResponse.json({ success: false, error: "Unable to load orders." }, { status: 500 })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const body = await request.json()
  if (body.action === "combine") {
    const id = typeof body.id === "string" ? body.id.trim() : ""
    const destinationBranch = typeof body.destinationBranch === "string" ? body.destinationBranch.trim() : ""
    const quantity = Number(body.quantity)
    if (!id || !branches.includes(destinationBranch) || !Number.isInteger(quantity) || quantity < 1) {
      return NextResponse.json({ success: false, error: "Order, destination branch, and a valid quantity are required." }, { status: 400 })
    }
    const { data: order, error: orderError } = await supabase.from("inventory_order").select("id, sku, quantity, combined_quantity, status").eq("id", id).single()
    if (orderError || !order) return NextResponse.json({ success: false, error: "Order not found." }, { status: 404 })
    if (!order.sku) return NextResponse.json({ success: false, error: "This order has no inventory SKU." }, { status: 400 })
    if (order.status !== "received") return NextResponse.json({ success: false, error: "Only received orders can be combined." }, { status: 400 })
    const remaining = Number(order.quantity) - Number(order.combined_quantity ?? 0)
    if (quantity > remaining) return NextResponse.json({ success: false, error: `Only ${remaining} item(s) remain to combine.` }, { status: 400 })
    const { data: item, error: itemError } = await supabase.from("inventory").select("id, stock").eq("sku", order.sku).eq("branch", destinationBranch).single()
    if (itemError || !item) return NextResponse.json({ success: false, error: `No inventory item with SKU ${order.sku} exists in the selected branch.` }, { status: 404 })
    const stock = Number(item.stock) + quantity
    const { error: inventoryError } = await supabase.from("inventory").update({ stock, status: inventoryStatus(stock) }).eq("id", item.id).eq("branch", destinationBranch)
    if (inventoryError) return NextResponse.json({ success: false, error: "Unable to update inventory stock." }, { status: 500 })
    const combinedQuantity = Number(order.combined_quantity ?? 0) + quantity
    const { error: updateError } = await supabase.from("inventory_order").update({ combined_quantity: combinedQuantity, status: combinedQuantity === Number(order.quantity) ? "received" : order.status }).eq("id", id)
    if (updateError) return NextResponse.json({ success: false, error: "Stock was updated, but the order progress could not be saved." }, { status: 500 })
    await logAdminAction(`Combined ${quantity} unit(s) from inventory order ${id} into ${destinationBranch}`)
    return NextResponse.json({ success: true, stock, combined_quantity: combinedQuantity })
  }

  if (body.action === "receive") {
    const id = typeof body.id === "string" ? body.id.trim() : ""
    const branch = typeof body.branch === "string" ? body.branch.trim() : ""
    if (!id || !branch) return NextResponse.json({ success: false, error: "Order and branch are required." }, { status: 400 })

    const { data: order, error: orderError } = await supabase.from("inventory_order").select("id, sku, quantity, status").eq("id", id).eq("branch", branch).single()
    if (orderError || !order) return NextResponse.json({ success: false, error: "Order not found." }, { status: 404 })
    if (order.status === "received") return NextResponse.json({ success: false, error: "This order has already been received." }, { status: 409 })
    if (order.status === "cancelled") return NextResponse.json({ success: false, error: "Cancelled orders cannot be received." }, { status: 400 })
    if (!order.sku) return NextResponse.json({ success: false, error: "This order has no inventory SKU." }, { status: 400 })

    const { data: item, error: itemError } = await supabase.from("inventory").select("id, stock").eq("sku", order.sku).eq("branch", branch).single()
    if (itemError || !item) return NextResponse.json({ success: false, error: `No inventory item with SKU ${order.sku} exists in this branch.` }, { status: 404 })
    const stock = Number(item.stock) + order.quantity
    const { error: inventoryError } = await supabase.from("inventory").update({ stock, status: inventoryStatus(stock) }).eq("id", item.id).eq("branch", branch)
    if (inventoryError) return NextResponse.json({ success: false, error: "Unable to update inventory stock." }, { status: 500 })
    const { error: updateError } = await supabase.from("inventory_order").update({ status: "received" }).eq("id", id).eq("branch", branch)
    if (updateError) return NextResponse.json({ success: false, error: "Stock was updated, but the order status could not be saved." }, { status: 500 })
    await logAdminAction(`Received inventory order ${id} (${order.sku}, ${order.quantity} unit(s))`)
    return NextResponse.json({ success: true, stock })
  }

  const order = { ...normalize(body), status: "ordered" }
  if (!valid(order)) return NextResponse.json({ success: false, error: "Invalid order." }, { status: 400 })
  const { data: inventoryItem, error: inventoryLookupError } = await findInventoryItem(order.sku)
  if (inventoryLookupError) return NextResponse.json({ success: false, error: "Unable to validate inventory SKU." }, { status: 500 })
  if (!inventoryItem) return NextResponse.json({ success: false, error: `SKU ${order.sku} does not exist in inventory.` }, { status: 400 })
  const { data, error } = await supabase.from("inventory_order").insert({
    id: `order-${randomUUID().split("-")[0]}`,
    ...order,
    item_name: inventoryItem.name,
  }).select().single()
  if (error) return NextResponse.json({ success: false, error: "Unable to create order." }, { status: 500 })
  await logAdminAction(`Created inventory order ${data.id} (${order.sku}, ${order.quantity} unit(s))`)
  return NextResponse.json({ success: true, data }, { status: 201 })
}

export async function PATCH(request: Request) {
  const body = await request.json()
  const id = typeof body.id === "string" ? body.id.trim() : ""
  const order = normalize(body)
  if (!id || !valid(order)) return NextResponse.json({ success: false, error: "Invalid order update." }, { status: 400 })
  const { data: inventoryItem, error: inventoryLookupError } = await findInventoryItem(order.sku)
  if (inventoryLookupError) return NextResponse.json({ success: false, error: "Unable to validate inventory SKU." }, { status: 500 })
  if (!inventoryItem) return NextResponse.json({ success: false, error: `SKU ${order.sku} does not exist in inventory.` }, { status: 400 })
  const { data, error } = await supabase.from("inventory_order").update({
    ...order,
    item_name: inventoryItem.name,
  }).eq("id", id).select().single()
  if (error) return NextResponse.json({ success: false, error: "Unable to update order." }, { status: 500 })
  await logAdminAction(`Updated inventory order ${data.id} (${order.sku}, ${order.quantity} unit(s))`)
  return NextResponse.json({ success: true, data })
}

export async function DELETE(request: Request) {
  const { id, branch } = await request.json()
  if (typeof id !== "string") return NextResponse.json({ success: false, error: "Order is required." }, { status: 400 })
  let query = supabase.from("inventory_order").delete().eq("id", id.trim()).select("id, sku")
  query = typeof branch === "string" && branch.trim() ? query.eq("branch", branch.trim()) : query.is("branch", null)
  const { data, error } = await query
  if (error) return NextResponse.json({ success: false, error: "Unable to delete order." }, { status: 500 })
  if (data?.length) await logAdminAction(`Deleted inventory order ${id.trim()}`)
  return NextResponse.json({ success: true })
}
