"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { NavUser } from "@/components/nav-user";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  ClipboardList,
  Combine,
  PackageCheck,
  PackagePlus,
  Pencil,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { TableSkeletonRows } from "@/components/admin/table-skeleton-rows";

type OrderStatus = "ordered" | "received" | "cancelled";
type Order = {
  id: string;
  item_name: string;
  sku: string | null;
  quantity: number;
  combined_quantity: number;
  status: OrderStatus;
  branch: string;
  created_at: string;
};
type InventoryOption = {
  name: string;
  sku: string;
  category: string;
  stock_unit: string;
  branches: string[];
};
type OrderForm = {
  sku: string;
  quantity: string;
  status: OrderStatus;
};
const emptyForm: OrderForm = {
  sku: "",
  quantity: "",
  status: "ordered",
};
const statusLabel = (status: OrderStatus) =>
  status.replace("_", " ").replace(/^./, (letter) => letter.toUpperCase());
const capitalizeWords = (value: string) =>
  value.replace(/\b\w/g, (letter) => letter.toUpperCase());
const branches = [
  { label: "SM Branch", value: "sm" },
  { label: "Gateway 1", value: "gateway" },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryOption[]>([]);
  const [filter, setFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [form, setForm] = useState<OrderForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [combineOpen, setCombineOpen] = useState(false);
  const [combiningOrder, setCombiningOrder] = useState<Order | null>(null);
  const [combineBranch, setCombineBranch] = useState("");
  const [combineQuantity, setCombineQuantity] = useState("");
  const [combining, setCombining] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const activeFetches = useRef(0);

  const loadOrders = async () => {
    activeFetches.current += 1;
    setIsFetching(true);

    try {
      const [ordersResponse, inventoryResponse] = await Promise.all([
        fetch("/api/admin/inventory/orders"),
        fetch("/api/admin/inventory"),
      ]);
      const ordersResult = await ordersResponse.json();
      const inventoryResult = await inventoryResponse.json();
      if (!ordersResponse.ok) throw new Error(ordersResult.error || "Unable to load orders.");
      if (!inventoryResponse.ok) throw new Error(inventoryResult.error || "Unable to load inventory.");
      setOrders(ordersResult.data ?? []);
      const uniqueItems = new Map<string, InventoryOption>();
      (inventoryResult.data ?? []).forEach((item: InventoryOption & { branch?: string }) => {
        if (!item.sku) return;
        const existing = uniqueItems.get(item.sku);
        if (existing) {
          if (item.branch && !existing.branches.includes(item.branch)) existing.branches.push(item.branch);
          return;
        }
        uniqueItems.set(item.sku, {
          name: item.name,
          sku: item.sku,
          category: item.category ?? "",
          stock_unit: item.stock_unit ?? "units",
          branches: item.branch ? [item.branch] : [],
        });
      });
      setInventoryItems([...uniqueItems.values()].sort((first, second) => first.name.localeCompare(second.name)));
    } finally {
      activeFetches.current -= 1;
      setIsFetching(activeFetches.current > 0);
    }
  };

  useEffect(() => {
    Promise.resolve()
      .then(() => loadOrders())
      .catch((loadError) => toast.error(loadError instanceof Error ? loadError.message : "Unable to load orders."));
  }, []);

  const saveOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/admin/inventory/orders", {
        method: editingOrder ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          quantity: Number(form.quantity),
          branch: editingOrder?.branch ?? null,
          combined_quantity: editingOrder?.combined_quantity ?? 0,
          ...(editingOrder ? { id: editingOrder.id } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to save order.");
      await loadOrders();
      setDialogOpen(false);
      setEditingOrder(null);
      setForm(emptyForm);
      toast.success(editingOrder ? "Order updated." : "Order added.");
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : "Unable to save order.");
    } finally {
      setSaving(false);
    }
  };

  const deleteOrder = async (order: Order) => {
    toast(`Delete order for ${capitalizeWords(order.item_name)}?`, {
      action: { label: "Delete", onClick: () => void removeOrder(order) },
      cancel: { label: "Cancel", onClick: () => undefined },
    });
  };

  const removeOrder = async (order: Order) => {
    const response = await fetch("/api/admin/inventory/orders", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: order.id, branch: order.branch }),
    });
    if (!response.ok) {
      const result = await response.json();
      toast.error(result.error || "Unable to delete order.");
      return;
    }
    await loadOrders();
    toast.success("Order deleted.");
  };

  const openCombine = (order: Order) => {
    if (order.status !== "received") {
      toast.error("Receive this order before combining its stock.");
      return;
    }
    setCombiningOrder(order);
    setCombineBranch("");
    setCombineQuantity(String(order.quantity - (order.combined_quantity ?? 0)));
    setCombineOpen(true);
  };

  const combineOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!combiningOrder) return;
    setCombining(true);
    try {
      const response = await fetch("/api/admin/inventory/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "combine",
          id: combiningOrder.id,
          destinationBranch: combineBranch,
          quantity: Number(combineQuantity),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to combine order.");
      await loadOrders();
      setCombineOpen(false);
      setCombiningOrder(null);
      toast.success("Stock combined into the selected branch.");
    } catch (combineError) {
      toast.error(combineError instanceof Error ? combineError.message : "Unable to combine order.");
    } finally {
      setCombining(false);
    }
  };

  const openEdit = (order: Order) => {
    setEditingOrder(order);
    setForm({
      sku: order.sku ?? "",
      quantity: String(order.quantity),
      status: order.status,
    });
    setDialogOpen(true);
  };
  const visibleOrders =
    filter === "all"
      ? orders
      : orders.filter((order) => order.status === filter);
  const orderedCount = orders.filter((order) => order.status === "ordered").length;
  const itemOptions =
    form.sku && !inventoryItems.some((item) => item.sku === form.sku) && editingOrder
      ? [{ name: editingOrder.item_name, sku: form.sku, category: "", stock_unit: "units", branches: [] }, ...inventoryItems]
      : inventoryItems;
  const selectedItem = itemOptions.find((item) => item.sku === form.sku);
  const selectedBranchLabels = selectedItem?.branches
    .map((branch) => branches.find((option) => option.value === branch)?.label ?? capitalizeWords(branch))
    .join(", ");

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-muted">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b bg-card">
          <div className="px-4">
            <SidebarTrigger />
          </div>
          <div className="px-4">
            <NavUser />
          </div>
        </header>
        <main className="p-3 pt-6 sm:p-6 sm:pt-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <Button variant="ghost" className="mb-3 px-0" asChild>
                <a href="/admin/inventory">
                  <ArrowLeft className="size-4" /> Back to inventory
                </a>
              </Button>
              <h1 className="text-2xl font-bold">Purchase Orders</h1>
              <p className="mt-1 text-muted-foreground">Track supplies across all branches.</p>
            </div>
            <Button
              className="bg-primary font-bold text-primary-foreground hover:bg-primary/90"
              onClick={() => {
                setEditingOrder(null);
                setForm(emptyForm);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> Add Order
            </Button>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="flex-row items-start justify-between border-none p-6 shadow-none">
              <div>
                <p className="text-sm text-muted-foreground">ALL ORDERS</p>
                <p className="mt-2 text-3xl font-bold">{orders.length}</p>
              </div>
              <ClipboardList className="size-5 text-blue-600 dark:text-blue-300" />
            </Card>
            <Card className="flex-row items-start justify-between border-none p-6 shadow-none">
              <div>
                <p className="text-sm text-muted-foreground">ORDERED</p>
                <p className="mt-2 text-3xl font-bold">{orderedCount}</p>
              </div>
              <Truck className="size-5 text-amber-600 dark:text-amber-300" />
            </Card>
            <Card className="flex-row items-start justify-between border-none p-6 shadow-none">
              <div>
                <p className="text-sm text-muted-foreground">RECEIVED</p>
                <p className="mt-2 text-3xl font-bold">
                  {orders.filter((order) => order.status === "received").length}
                </p>
              </div>
              <PackageCheck className="size-5 text-emerald-600 dark:text-emerald-300" />
            </Card>
          </div>
          <Card className="mt-6 overflow-hidden border-none p-0 shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
              <h2 className="text-xl font-bold">Orders for all branches</h2>
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="ordered">Ordered</SelectItem>
                  <SelectItem value="received">Received</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Item</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead>Combined</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isFetching ? (
                  <TableSkeletonRows columns={8} rows={7} />
                ) : visibleOrders.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-10 text-center text-muted-foreground"
                    >
                      No orders found.
                    </TableCell>
                  </TableRow>
                ) : visibleOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-semibold">
                      {capitalizeWords(order.item_name.length > 30 ? order.item_name.slice(0, 30) + "..." : order.item_name)}
                    </TableCell>
                    <TableCell>{order.sku || "-"}</TableCell>
                    <TableCell>{order.quantity}</TableCell>
                    <TableCell>{order.combined_quantity ?? 0} / {order.quantity}</TableCell>
                    <TableCell>{order.branch ? capitalizeWords(order.branch) : "All branches"}</TableCell>
                    <TableCell>
                      <Badge
                        className={cn(
                          "rounded-md",
                          order.status === "received"
                            ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : order.status === "cancelled"
                              ? "bg-muted text-muted-foreground"
                              : "bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300",
                        )}
                      >
                        {statusLabel(order.status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {new Date(order.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(order)}
                          aria-label={`Edit order for ${order.item_name}`}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        {(order.combined_quantity ?? 0) < order.quantity && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openCombine(order)}
                            disabled={order.status !== "received"}
                            title={order.status === "received" ? "Combine received stock" : "Receive this order before combining stock"}
                            aria-label={`Combine stock for ${order.item_name}`}
                          >
                            <Combine className="size-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-primary"
                          onClick={() => void deleteOrder(order)}
                          aria-label={`Delete order for ${order.item_name}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </main>
      </SidebarInset>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={saveOrder} autoComplete="off" className="grid gap-6">
            <DialogHeader className="pr-8">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-primary">
                  <PackagePlus className="size-5" />
                </div>
                <div className="space-y-1">
                  <DialogTitle>
                    {editingOrder ? "Edit purchase order" : "New purchase order"}
                  </DialogTitle>
                  <DialogDescription>
                    Orders are created from the inventory catalog. Combine the order later to add stock to a branch.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="order-item">Inventory item</Label>
                <Select
                  value={form.sku}
                  onValueChange={(sku) => setForm({ ...form, sku })}
                  disabled={itemOptions.length === 0}
                >
                  <SelectTrigger id="order-item" className="h-auto min-h-10 w-full py-2">
                    <SelectValue placeholder="Select an item from inventory" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {itemOptions.map((item) => (
                      <SelectItem key={item.sku} value={item.sku} className="items-start py-2">
                        <span className="flex flex-col">
                          <span className="font-medium">{capitalizeWords(item.name)}</span>
                          <span className="text-xs text-muted-foreground">{item.sku}{item.category ? ` · ${capitalizeWords(item.category)}` : ""}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {itemOptions.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No catalog items yet. Add an inventory item first, then create an order.
                  </p>
                )}
              </div>
              {selectedItem && (
                <div className="rounded-lg border bg-muted/40 px-4 py-3">
                  <p className="text-sm font-medium text-foreground">{capitalizeWords(selectedItem.name)}</p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">SKU</dt>
                      <dd className="font-medium">{selectedItem.sku}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Category</dt>
                      <dd className="font-medium">{selectedItem.category ? capitalizeWords(selectedItem.category) : "—"}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-muted-foreground">Available at</dt>
                      <dd className="font-medium">{selectedBranchLabels || "No branch assignment"}</dd>
                    </div>
                  </dl>
                </div>
              )}
              <div className="grid gap-2">
                <Label htmlFor="order-quantity">Quantity</Label>
                <div className="relative">
                  <Input
                    id="order-quantity"
                    type="number"
                    min="1"
                    placeholder="0"
                    value={form.quantity}
                    onChange={(event) =>
                      setForm({ ...form, quantity: event.target.value })
                    }
                    className="pr-20"
                    required
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
                    {selectedItem?.stock_unit ? selectedItem.stock_unit : "units"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  Enter how many units to order. This does not change stock until the order is combined.
                </p>
              </div>
              {editingOrder && (
                <div className="grid gap-2">
                  <Label htmlFor="order-status">Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(value: OrderStatus) =>
                      setForm({ ...form, status: value })
                    }
                  >
                    <SelectTrigger id="order-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ordered">Ordered</SelectItem>
                      <SelectItem value="received">Received</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <Separator />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving || !form.sku || !form.quantity}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {saving ? "Saving..." : editingOrder ? "Save changes" : "Create order"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={combineOpen} onOpenChange={setCombineOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={combineOrder} autoComplete="off">
            <DialogHeader>
              <DialogTitle>Combine stock</DialogTitle>
              <DialogDescription>
                Choose where to add the received stock and how many units to combine.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="combine-branch">Destination branch</Label>
                <Select value={combineBranch} onValueChange={setCombineBranch} required>
                  <SelectTrigger id="combine-branch" className="w-full">
                    <SelectValue placeholder="Select a branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((branch) => (
                      <SelectItem key={branch.value} value={branch.value}>
                        {branch.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="combine-quantity">Quantity</Label>
                  {combiningOrder && (
                    <span className="text-xs text-muted-foreground">
                      {combiningOrder.quantity - (combiningOrder.combined_quantity ?? 0)} available
                    </span>
                  )}
                </div>
                <Input
                  id="combine-quantity"
                  type="number"
                  min="1"
                  max={combiningOrder ? combiningOrder.quantity - (combiningOrder.combined_quantity ?? 0) : undefined}
                  placeholder="Enter quantity"
                  value={combineQuantity}
                  onChange={(event) => setCombineQuantity(event.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter className="mt-6">
              <Button type="button" variant="outline" onClick={() => setCombineOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={combining || !combineBranch} className="bg-primary text-primary-foreground hover:bg-primary/90">
                {combining ? "Combining..." : "Combine stock"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}
