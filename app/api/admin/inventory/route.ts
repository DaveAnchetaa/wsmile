import { randomUUID } from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/utils/supabase/client"
import { logAdminAction } from "@/app/api/admin/audit-log"

const allowedStatuses = ["in_stock", "low_stock", "out_of_stock"]

const getInventoryStatus = (stock: number) => {
  if (stock === 0) return "out_of_stock"
  if (stock < 20) return "low_stock"
  return "in_stock"
}

const normalizeItem = (body: Record<string, unknown>) => ({
  name: typeof body.name === "string" ? body.name.trim() : "",
  category: typeof body.category === "string" ? body.category.trim() : "",
  sku: typeof body.sku === "string" ? body.sku.trim().toUpperCase() : "",
  stock: Number(body.stock),
  stock_unit: typeof body.stock_unit === "string" ? body.stock_unit.trim() : "",
  status: getInventoryStatus(Number(body.stock)),
  branch: typeof body.branch === "string" ? body.branch.trim() : "",
})

const validateItem = (item: ReturnType<typeof normalizeItem>) =>
  Boolean(
    item.name &&
    item.category &&
    item.sku &&
    item.stock_unit &&
    item.branch &&
    Number.isInteger(item.stock) &&
    item.stock >= 0 &&
    allowedStatuses.includes(item.status)
  )

export async function GET(request: NextRequest) {
  const branch = request.nextUrl.searchParams.get("branch")?.trim()

  try {
    let query = supabase.from("inventory").select("*").order("created_at", { ascending: false })
    if (branch) query = query.eq("branch", branch)

    const { data, error } = await query
    if (error) throw error

    return NextResponse.json({ success: true, data }, { status: 200 })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ success: false, error: "Unable to load inventory." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const items = Array.isArray(body) ? body : [body]

    if (!items.every((value): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value))) {
      return NextResponse.json({ success: false, error: "Invalid inventory item." }, { status: 400 })
    }

    const normalizedItems = items.map((value) => ({
      id: typeof value.id === "string" && value.id.trim() ? value.id.trim() : `inv-${randomUUID().split("-")[0]}`,
      ...normalizeItem(value),
    }))

    if (!normalizedItems.every(({ id, ...item }) => Boolean(id) && validateItem(item))) {
      return NextResponse.json({ success: false, error: "Invalid inventory item." }, { status: 400 })
    }

    const { data, error } = await supabase
      .from("inventory")
      .insert(normalizedItems)
      .select()

    if (error) {
      throw error
    }

    await logAdminAction(`Created ${data?.length ?? normalizedItems.length} inventory item(s): ${normalizedItems.map((item) => item.name).join(", ")}`)

    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ success: false, error: "Unable to create inventory item." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json()
    const id = typeof body.id === "string" ? body.id.trim() : ""
    const item = normalizeItem(body)
    if (!id || !validateItem(item)) {
      return NextResponse.json({ success: false, error: "Invalid inventory update." }, { status: 400 })
    }

    const { data, error } = await supabase.from("inventory").update(item).eq("id", id).select().single()
    if (error) throw error

    await logAdminAction(`Updated inventory item ${data.name} (${id})`)

    return NextResponse.json({ success: true, data }, { status: 200 })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ success: false, error: "Unable to update inventory item." }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = await request.json()
    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json({ success: false, error: "Item ID is required." }, { status: 400 })
    }

    const { data, error } = await supabase.from("inventory").delete().eq("id", id.trim()).select("name")
    if (error) throw error

    if (data?.length) await logAdminAction(`Deleted inventory item ${data[0].name} (${id.trim()})`)

    return NextResponse.json({ success: true }, { status: 200 })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ success: false, error: "Unable to delete inventory item." }, { status: 500 })
  }
}
