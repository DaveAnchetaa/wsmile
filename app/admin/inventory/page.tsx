"use client"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ClipboardList,
  AlertCircle,
  PackageCheck,
  ShoppingCart,
  Plus,
  ListFilter,
  TriangleAlert,
  Pencil,
  Trash2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { supabase } from "@/utils/supabase/client"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { TableSkeletonRows } from "@/components/admin/table-skeleton-rows"
import { getAdminBranch } from "@/app/lib/admin-branch"

// ---------------------------------------------------------------------------
// Static data — swap these for real queries once the endpoints are wired up
// ---------------------------------------------------------------------------

type InventoryItem = {
  id: string
  name: string
  category: string
  sku: string
  stock: number
  stock_unit: string
  status: "in_stock" | "low_stock" | "out_of_stock"
  branch: string
}

const getInventoryStatus = (stock: number): InventoryItem["status"] => {
  if (stock === 0) return "out_of_stock"
  if (stock < 20) return "low_stock"
  return "in_stock"
}

const capitalizeWords = (value: string) => value.replace(/\b\w/g, (letter) => letter.toUpperCase())

export default function InventoryPage() {
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([])
  const [pendingOrders, setPendingOrders] = useState(0)
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isFetching, setIsFetching] = useState(false)
  const activeFetches = useRef(0)
  const [newItem, setNewItem] = useState({ name: "", category: "", sku: "", stock: "", stock_unit: "units" })

  const loadInventory = async () => {
    const branch = getAdminBranch()

    activeFetches.current += 1
    setIsFetching(true)

    try {
      const [inventoryResponse, ordersResponse] = await Promise.all([
        fetch(`/api/admin/inventory?branch=${encodeURIComponent(branch)}`),
        fetch(`/api/admin/inventory/orders?branch=${encodeURIComponent(branch)}`),
      ])
      const inventoryResult = await inventoryResponse.json()
      const ordersResult = await ordersResponse.json()
      if (!inventoryResponse.ok) throw new Error(inventoryResult.error || "Unable to load inventory.")
      if (!ordersResponse.ok) throw new Error(ordersResult.error || "Unable to load orders.")
      setInventoryItems(inventoryResult.data ?? [])
      const orderRows = ordersResult.data ?? []
      setPendingOrders(orderRows.filter((order: { status: string }) => order.status === "ordered").length)
    } finally {
      activeFetches.current -= 1
      setIsFetching(activeFetches.current > 0)
    }
  }

  useEffect(() => {
    const branch = getAdminBranch()

    const loadCurrentInventory = () => loadInventory()
      .catch((error) => toast.error(error instanceof Error ? error.message : "Unable to load inventory."))

    void loadCurrentInventory()

    const channel = supabase
      .channel(`inventory-${branch}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "inventory",
          filter: `branch=eq.${branch}`,
        },
        () => {
          void loadCurrentInventory()
        },
      )
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Inventory realtime subscription failed", { status, error })
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  const saveInventoryItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const branch = getAdminBranch()

    setIsSaving(true)
    try {
      const stock = Number(newItem.stock)
      const response = await fetch("/api/admin/inventory", {
        method: editingItem ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newItem, stock, status: getInventoryStatus(stock), branch, ...(editingItem ? { id: editingItem.id } : {}) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to add inventory item.")
      await loadInventory()
      setNewItem({ name: "", category: "", sku: "", stock: "", stock_unit: "units" })
      setDialogOpen(false)
      setEditingItem(null)
      toast.success(editingItem ? "Inventory item updated." : "Inventory item added.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save inventory item.")
    } finally {
      setIsSaving(false)
    }
  }

  const deleteInventoryItem = async (item: InventoryItem) => {
    toast(`Delete ${capitalizeWords(item.name)}?`, {
      action: { label: "Delete", onClick: () => void removeInventoryItem(item) },
      cancel: { label: "Cancel", onClick: () => undefined },
    })
  }

  const removeInventoryItem = async (item: InventoryItem) => {
    const response = await fetch("/api/admin/inventory", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    })
    const result = await response.json()
    if (!response.ok) {
      toast.error(result.error || "Unable to delete inventory item.")
      return
    }
    await loadInventory()
    toast.success("Inventory item deleted.")
  }

  const openEditDialog = (item: InventoryItem) => {
    setEditingItem(item)
    setNewItem({ name: item.name, category: item.category, sku: item.sku, stock: String(item.stock), stock_unit: item.stock_unit })
    setDialogOpen(true)
  }

  const categories = Array.from(new Set(inventoryItems.map((item) => item.category)))
  const visibleItems = inventoryItems.filter((item) => (
    categoryFilter === "all" || item.category === categoryFilter
  ) && (
    statusFilter === "all" || getInventoryStatus(item.stock) === statusFilter
  ))
  const lowStockAlerts = inventoryItems
    .filter((item) => getInventoryStatus(item.stock) !== "in_stock")
    .sort((first, second) => first.stock - second.stock)
    .slice(0, 5)
    .map((item) => ({
      name: item.name,
      level: getInventoryStatus(item.stock) === "out_of_stock" ? "CRITICAL" : "LOW",
      sub: `Stock: ${item.stock} ${item.stock_unit} remaining`,
    }))
  const summaryStats = [
    { label: "TOTAL SKUS", value: inventoryItems.length.toString(), icon: ClipboardList },
    { label: "OUT OF STOCK", value: inventoryItems.filter((item) => getInventoryStatus(item.stock) === "out_of_stock").length.toString().padStart(2, "0"), icon: AlertCircle },
    { label: "PENDING ORDERS", value: pendingOrders.toString(), icon: PackageCheck },
  ]

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-muted/50">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b bg-card px-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">Inventory</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Monitor clinic supplies and manage stock by branch.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="outline" className="h-10" asChild>
                <a href="/admin/inventory/orders">
                <ShoppingCart className="size-4" />
                Orders
                </a>
              </Button>
              <Button className="h-10 bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => { setEditingItem(null); setDialogOpen(true) }}>
                <Plus className="size-4" />
                Add item
              </Button>
            </div>
          </div>

          {/* Summary stat cards */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {summaryStats.map((stat) => (
              <Card
                key={stat.label}
                className="flex-row items-center justify-between rounded-lg border bg-card p-4 shadow-sm shadow-foreground/5"
              >
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {stat.label}
                  </p>
                  {isFetching ? <Skeleton className="mt-2 h-8 w-20" /> : <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{stat.value}</p>}
                </div>
                <div
                  className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted"
                >
                  <stat.icon className="size-4 text-muted-foreground" />
                </div>
              </Card>
            ))}
          </div>

          <div className="mt-5 flex flex-col items-stretch gap-4 xl:flex-row xl:items-start">
            {/* ------------------------------------------------------------ */}
            {/* Left column                                                  */}
            {/* ------------------------------------------------------------ */}
            <Card className="min-w-0 flex-1 gap-0 overflow-hidden rounded-lg border bg-card p-0 shadow-sm shadow-foreground/5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
                <div>
                  <h2 className="text-base font-semibold text-foreground">Current stock</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{visibleItems.length} {visibleItems.length === 1 ? "item" : "items"} shown</p>
                </div>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="w-full font-medium sm:w-44">
                      <SelectValue placeholder="All Categories" />
                    </SelectTrigger>
                    <SelectContent className="capitalize">
                      <SelectItem value="all">All Categories</SelectItem>
                      {categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="icon" aria-label="Filter inventory">
                        <ListFilter className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel>Filter by status</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuRadioGroup value={statusFilter} onValueChange={setStatusFilter}>
                        <DropdownMenuRadioItem value="all">All statuses</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="in_stock">In stock</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="low_stock">Low stock</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="out_of_stock">Out of stock</DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead>Item Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Stock Level</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                  {isFetching ? (
                    <TableSkeletonRows columns={6} rows={7} />
                  ) : visibleItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No inventory items found.</TableCell>
                    </TableRow>
                  ) : visibleItems.map((item) => {
                    const status = getInventoryStatus(item.stock)
                    return (
                    <TableRow key={item.id}>
                      <TableCell className="font-semibold text-foreground max-w-45">
                        {capitalizeWords(item.name.length > 30 ? item.name.slice(0, 30) + "..." : item.name)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{capitalizeWords(item.category)}</TableCell>
                      <TableCell className="text-muted-foreground">{item.sku}</TableCell>
                      <TableCell>
                        <span className="font-semibold text-foreground">{item.stock}</span>{" "}
                        <span className="text-muted-foreground">{item.stock_unit.toUpperCase()}</span>
                      </TableCell>
                      <TableCell>
                        <Badge className={cn(
                          "rounded-md font-semibold",
                          status === "in_stock" ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300" : status === "low_stock" ? "bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300" : "bg-destructive/10 text-primary"
                        )}>
                          {status ==="out_of_stock" ? "OUT OF STOCK" : status === "in_stock" ? "IN STOCK" : "LOW STOCK"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditDialog(item)} aria-label={`Edit ${item.name}`}><Pencil className="size-4" /></Button>
                          <Button variant="ghost" size="icon" className="text-primary hover:text-primary" onClick={() => void deleteInventoryItem(item)} aria-label={`Delete ${item.name}`}><Trash2 className="size-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    )
                  })}
                  </TableBody>
                </Table>
              </div>
            </Card>

            {/* ------------------------------------------------------------ */}
            {/* Right column                                                 */}
            {/* ------------------------------------------------------------ */}
            <div className="flex w-full shrink-0 flex-col gap-4 xl:w-80">
              {/* Low stock alerts */}
              <Card className="gap-0 rounded-lg border bg-card p-0 shadow-sm shadow-foreground/5">
                <div className="flex items-center justify-between border-b px-4 py-4">
                  <div className="flex items-center gap-2">
                    <TriangleAlert className="size-4 text-muted-foreground" />
                    <h3 className="text-sm font-semibold text-foreground">Needs attention</h3>
                  </div>
                  {lowStockAlerts.length > 0 && <span className="rounded-full bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">{lowStockAlerts.length}</span>}
                </div>
                <div className="flex flex-col divide-y px-4">
                  {lowStockAlerts.map((alert) => (
                    <div key={alert.name} className="py-3 first:pt-4 last:pb-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-medium text-foreground">{capitalizeWords(alert.name)}</p>
                        <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide", alert.level === "CRITICAL" ? "bg-destructive/10 text-primary" : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300")}>
                          {alert.level === "CRITICAL" ? "OUT OF STOCK" : "LOW STOCK"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{alert.sub}</p>
                    </div>
                  ))}
                  {lowStockAlerts.length === 0 && <p className="py-5 text-sm text-muted-foreground">All tracked items are above the low-stock threshold.</p>}
                </div>
              </Card>
            </div>
          </div>
        </main>
      </SidebarInset>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={saveInventoryItem} autoComplete="off">
            <DialogHeader>
              <DialogTitle>{editingItem ? "Edit Inventory Item" : "Add Inventory Item"}</DialogTitle>
              <DialogDescription>
                {editingItem
                  ? "Update this supply in the selected branch inventory."
                  : "Add a supply to the selected branch inventory."}
              </DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="item-name">Item name</Label>
                <Input
                  id="item-name"
                  placeholder="e.g. Disposable Nitrile Gloves (M)"
                  value={newItem.name}
                  onChange={(event) => setNewItem({ ...newItem, name: event.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="item-category">Category</Label>
                  <Input
                    id="item-category"
                    placeholder="e.g. PPE"
                    value={newItem.category}
                    onChange={(event) => setNewItem({ ...newItem, category: event.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="item-sku">SKU</Label>
                  <Input
                    id="item-sku"
                    placeholder="e.g. GLV-402-M"
                    value={newItem.sku}
                    onChange={(event) => setNewItem({ ...newItem, sku: event.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="item-stock">Stock</Label>
                  <Input
                    id="item-stock"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={newItem.stock}
                    onChange={(event) => setNewItem({ ...newItem, stock: event.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="item-unit">Unit</Label>
                  <Input
                    id="item-unit"
                    placeholder="e.g. units, boxes"
                    value={newItem.stock_unit}
                    onChange={(event) => setNewItem({ ...newItem, stock_unit: event.target.value })}
                    required
                  />
                </div>
              </div>
            </div>
            <DialogFooter className="mt-6">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} className="bg-primary text-primary-foreground hover:bg-primary/90">
                {isSaving ? "Saving..." : editingItem ? "Save Changes" : "Add Item"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  )
}
