"use client"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Wallet,
  Banknote,
  Search,
  Download,
  Pencil,
  MoreHorizontal,
  CreditCard,
  Landmark,
  Smartphone,
  AlertTriangle,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { UseAdminStore } from "@/app/state/use-admin-store"
import { format } from "date-fns"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useInitials } from "@/hooks/use-initials"
import type { FormEvent } from "react"
import { TableSkeletonRows } from "@/components/admin/table-skeleton-rows"
import { formatStatus } from "@/lib/utils"
import { toast } from "sonner"
import { getAdminBranch } from "@/app/lib/admin-branch"

const tabs = ["All Invoices", "Paid", "Pending", "Overdue"]
const paymentMethodOptions = [
  { value: "unpaid", label: "Not recorded" },
  { value: "cash", label: "Cash" },
  { value: "gcash", label: "GCash" },
  { value: "credit_card", label: "Credit card" },
  { value: "debit_card", label: "Debit card" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "other", label: "Other" },
]

function normalizePaymentMethod(value: string | null | undefined) {
  const normalized = value?.toLowerCase().replace(/[^a-z]/g, "") ?? ""
  if (normalized.includes("unpaid") || normalized.includes("notrecorded")) return "unpaid"
  if (normalized.includes("gcash")) return "gcash"
  if (normalized.includes("credit")) return "credit_card"
  if (normalized.includes("debit")) return "debit_card"
  if (normalized.includes("bank") || normalized.includes("transfer")) return "bank_transfer"
  if (normalized.includes("cash")) return "cash"
  if (normalized.includes("other")) return "other"
  return "other"
}

function paymentMethodLabel(value: string | null | undefined) {
  const normalized = normalizePaymentMethod(value)
  return paymentMethodOptions.find((option) => option.value === normalized)?.label ?? "Other"
}

export default function BillingPage() {
  const [activeTab, setActiveTab] = useState("All Invoices")
  const [invoiceSearch, setInvoiceSearch] = useState("")
  const { handleGetAllBilling,
    billing,
    handleGetDailyRevenue,
    dailyRevenue,
    handleGetAllRevenue,
    revenue,
    isFetching
  } = UseAdminStore()
  const getIntial = useInitials()
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null)
  const [editAmount, setEditAmount] = useState("")
  const [editStatus, setEditStatus] = useState("pending")
  const [editPaymentMethod, setEditPaymentMethod] = useState("unpaid")
  const [isSaving, setIsSaving] = useState(false)
  const [branch, setBranch] = useState("sm")

  const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const billingRecords = Array.isArray(billing) ? billing : []

  const overduePayments = billingRecords.filter(
    (invoice) => invoice.status?.toLowerCase() === "overdue"
  ).length

  const editingInvoice = billingRecords.find((invoice) => invoice.id === editingInvoiceId)

  const openEditInvoice = (invoice: typeof billing[number]) => {
    setEditingInvoiceId(invoice.id)
    setEditAmount(invoice.bill === null ? "" : String(invoice.bill))
    setEditStatus(invoice.status?.toLowerCase() || "pending")
    setEditPaymentMethod(normalizePaymentMethod(invoice.payment_method))
  }

  const saveInvoice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingInvoiceId) return
    if (editStatus === "paid" && !editAmount.trim()) {
      toast.error("Enter the amount before marking this invoice paid.")
      return
    }
    if (editStatus === "paid" && editPaymentMethod === "unpaid") {
      toast.error("Choose a payment method before marking this invoice paid.")
      return
    }

    setIsSaving(true)
    try {
      const response = await fetch("/api/admin/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingInvoiceId,
          bill: editAmount,
          status: editStatus,
          payment_method: editPaymentMethod,
        }),
      })

      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error ?? "Unable to save billing record")

      await handleGetAllBilling(branch)
      setEditingInvoiceId(null)
      if (result.receiptEmailSent === true) {
        toast.success("Invoice updated and e-receipt sent to the patient.")
      } else if (result.receiptEmailSent === false) {
        toast.warning("Invoice updated, but the e-receipt email could not be sent.")
      } else {
        toast.success("Invoice updated.")
      }
    } catch (error) {
      console.error(error)
      toast.error(error instanceof Error ? error.message : "Unable to save billing record")
    } finally {
      setIsSaving(false)
    }
  }

  const paymentMethodTotals = billingRecords.reduce<Record<string, number>>((totals, invoice) => {
    if (invoice.status?.toLowerCase() !== "paid") return totals
    const method = normalizePaymentMethod(invoice.payment_method)
    if (method === "unpaid") return totals
    const key = method === "credit_card" || method === "debit_card" ? "card" : method
    const amount = Number(invoice.bill ?? 0)
    totals[key] = (totals[key] ?? 0) + (Number.isFinite(amount) ? amount : 0)
    return totals
  }, {})

  const paymentTotal = Object.values(paymentMethodTotals).reduce((total, amount) => total + amount, 0)
  const paymentMethods = [
    { key: "card", label: "Credit/Debit Card", icon: CreditCard, barColor: "bg-primary" },
    { key: "gcash", label: "GCash", icon: Smartphone, barColor: "bg-primary" },
    { key: "cash", label: "Cash", icon: Landmark, barColor: "bg-primary" },
    { key: "bank_transfer", label: "Bank transfer", icon: Banknote, barColor: "bg-primary" },
    { key: "other", label: "Other", icon: MoreHorizontal, barColor: "bg-primary" },
  ]
    .map((method) => ({
      ...method,
      amount: paymentMethodTotals[method.key] ?? 0,
      percent: paymentTotal === 0 ? 0 : ((paymentMethodTotals[method.key] ?? 0) / paymentTotal) * 100,
    }))
    .filter((method) => method.amount > 0)

  useEffect(() => {
    const savedBranch = getAdminBranch()
    setBranch(savedBranch)
    handleGetAllBilling(savedBranch)
    handleGetAllRevenue(savedBranch)
    handleGetDailyRevenue(savedBranch)
  }, [handleGetAllBilling, handleGetAllRevenue, handleGetDailyRevenue])

  const summaryStats = [
    {
      label: "PAID TO DATE",
      value: Intl.NumberFormat("en-Us", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(revenue),
      icon: Wallet,
    },
    {
      label: "PAID TODAY",
      value: Intl.NumberFormat("en-Us", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(dailyRevenue),
      icon: Banknote,
    },
    {
      label: "OVERDUE INVOICES",
      value: String(overduePayments),
      icon: AlertTriangle,
    },
  ]

  const normalizedInvoiceSearch = invoiceSearch.trim().toLowerCase().replace(/^#/, "")
  const searchedBilling = billingRecords.filter((invoice) =>
    invoice.id.toLowerCase().replace(/^#/, "").includes(normalizedInvoiceSearch)
  )
  const filteredBilling = searchedBilling.filter((invoice) => {
    const status = invoice.status?.toLowerCase()
    if (activeTab === "Paid") return status === "paid"
    if (activeTab === "Pending") return status === "pending" || status === "unpaid"
    if (activeTab === "Overdue") return status === "overdue"
    return true
  })

  const exportBilling = () => {
    const escapeCsvValue = (value: string | number | null | undefined) => {
      const text = String(value ?? "")
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
    }

    const rows = [
      ["Invoice ID", "Patient", "Treatment", "Date", "Amount", "Status", "Payment Method"],
      ...filteredBilling.map((invoice) => [
        `#${invoice.id.replace(/^#/, "")}`,
        invoice.patient.name,
        invoice.appointment.treatment,
        format(new Date(invoice.appointment.appointment_date), "MMMM dd, yyyy hh:mm a"),
        invoice.bill ?? "",
        invoice.status,
        invoice.payment_method,
      ]),
    ]

    const csv = rows.map((row) => row.map(escapeCsvValue).join(",")).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `billing-invoices-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] p-3 sm:p-6 lg:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Finance</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Billing</h1>
              <p className="mt-1 text-sm text-muted-foreground">Invoices, payments, and overdue balances</p>
            </div>
            <Button variant="outline" className="border-border bg-card font-medium" onClick={exportBilling}>
              <Download className="size-4" /> Export invoices
            </Button>
          </div>

          {/* Summary stat cards */}
          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {summaryStats.map((stat) => (
              <Card key={stat.label} className="gap-3 rounded-lg border border-border bg-card p-5 shadow-sm ring-0">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</p>
                  <stat.icon className="size-4 text-muted-foreground" />
                </div>
                <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{stat.value}</p>
              </Card>
            ))}
          </div>

          {/* Invoices */}
          <Card className="mt-6 gap-0 overflow-hidden rounded-lg border border-border bg-card p-0 shadow-sm ring-0">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4 lg:px-6">
              <div>
                <h2 className="font-semibold text-foreground">Invoices</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{branch === "gateway" ? "Gateway 1" : "SM Branch"} · patient charges and payment status</p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
                {tabs.map((tab) => (
                  <Button
                    key={tab}
                    variant={activeTab === tab ? "outline" : "ghost"}
                    onClick={() => setActiveTab(tab)}
                    aria-pressed={activeTab === tab}
                    className={cn(
                      "h-8 rounded-md px-3 text-xs font-medium",
                      activeTab === tab
                        ? "border-border bg-card text-foreground shadow-sm hover:bg-card"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {tab}
                  </Button>
                ))}
              </div>
              <div className="flex w-full items-center gap-3 sm:w-auto">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    autoComplete="off"
                    value={invoiceSearch}
                    onChange={(event) => setInvoiceSearch(event.target.value)}
                    placeholder="Search invoice ID..."
                    aria-label="Search by invoice ID"
                    className="w-full border-border bg-card pl-9 sm:w-48"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto"><Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead>Invoice ID</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Treatment</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Payment method</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isFetching ?
                  <TableSkeletonRows columns={8} rows={7} />
                  : filteredBilling.length === 0 ?
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                        No invoices match your search.
                      </TableCell>
                    </TableRow>
                    : filteredBilling.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell className="font-medium text-foreground uppercase">#{inv.id}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="size-9">
                              {inv.patient.image ? (
                                <AvatarImage src={inv.patient.image} alt={inv.patient.name} />
                              ) : (
                                <AvatarFallback className="bg-muted text-xs font-semibold text-muted-foreground">
                                  {getIntial(inv.patient?.name)}
                                </AvatarFallback>
                              )}
                            </Avatar>
                            <span className="font-semibold text-foreground capitalize">{inv.patient.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground capitalize">{inv.appointment.treatment}</TableCell>
                        <TableCell className="text-muted-foreground">{format(new Date(inv.appointment.appointment_date), "MMMM dd, yyyy hh:mm a")}</TableCell>
                        <TableCell className="font-semibold text-foreground">{inv.bill === null ? "N/A" : <span>{Intl.NumberFormat("en-US", {
                          style: "currency",
                          currency: "PHP",
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }).format(
                          inv.bill,
                        )}</span>}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{paymentMethodLabel(inv.payment_method)}</TableCell>
                        <TableCell>
                          {inv.status && (
                            <Badge
                              className={`text-xs font-semibold px-3 py-1.5 rounded-full capitalize ${inv.status === "paid"
                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                                : inv.status === "unpaid"
                                  ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                                  : inv.status === "overdue"
                                    ? "bg-destructive/10 text-primary"
                                    : "bg-muted text-foreground"
                                }`}
                            >
                              {formatStatus(inv.status)}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-muted-foreground"
                            onClick={() => openEditInvoice(inv)}
                            aria-label={`Edit invoice ${inv.id}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
              </TableBody>
            </Table></div>
          </Card>

          <Card className="mt-6 gap-5 rounded-lg border border-border bg-card p-5 shadow-sm ring-0 lg:p-6">
              <div>
                <h2 className="font-semibold text-foreground">Payment method mix</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Recorded invoice amounts by payment method</p>
              </div>
              <div className="grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2">
                {paymentMethods.map((method) => (
                  <div key={method.label}>
                    <div className="mb-2 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <method.icon className="size-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium text-foreground">{method.label}</p>
                        </div>
                      </div>
                      <div className="text-right"><p className="text-sm font-semibold tabular-nums text-foreground">{currency.format(method.amount)}</p><p className="text-xs text-muted-foreground">{method.percent.toFixed(1)}%</p></div>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn("h-full rounded-full", method.barColor)}
                        style={{ width: `${method.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
                {paymentMethods.length === 0 && (
                  <p className="text-sm text-muted-foreground">No payment method data available.</p>
                )}
              </div>
          </Card>
        </main>

        <Dialog open={Boolean(editingInvoice)} onOpenChange={(open) => !open && setEditingInvoiceId(null)}>
          <DialogContent>
            <form onSubmit={saveInvoice} autoComplete="off">
              <DialogHeader>
                <DialogTitle>Edit Invoice #{editingInvoice?.id}</DialogTitle>
                <DialogDescription>Update the invoice amount, status, and payment method.</DialogDescription>
              </DialogHeader>
              <div className="mt-5 grid gap-4">
                <label className="text-sm font-medium text-foreground">
                  Amount
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editAmount}
                    onChange={(event) => setEditAmount(event.target.value)}
                    className="mt-1"
                    placeholder="Leave blank if unpaid"
                  />
                </label>
                <label className="text-sm font-medium text-foreground">
                  Status
                  <Select
                    value={editStatus}
                    onValueChange={setEditStatus}
                  >
                    <SelectTrigger className="mt-1 w-full">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="unpaid">Unpaid</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                      <SelectItem value="overdue">Overdue</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <label className="text-sm font-medium text-foreground">
                  Payment method
                  <Select value={editPaymentMethod} onValueChange={setEditPaymentMethod}>
                    <SelectTrigger className="mt-1 w-full">
                      <SelectValue placeholder="Select payment method" />
                    </SelectTrigger>
                    <SelectContent>
                      {paymentMethodOptions.map((method) => <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </label>
              </div>
              <DialogFooter className="mt-6">
                <Button type="submit" disabled={isSaving} className="bg-primary text-primary-foreground hover:bg-primary/90">
                  {isSaving ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </SidebarInset>
    </SidebarProvider>
  )
}
