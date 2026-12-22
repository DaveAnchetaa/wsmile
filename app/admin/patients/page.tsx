"use client"
import { useBranches } from "@/app/lib/branch-provider"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { addMonths, format, isValid, parseISO } from "date-fns"
import Image from "next/image"
import Link from "next/link"
import { CalendarDays, ChevronLeft, ChevronRight, ImagePlus, Search, Send, UserRound, UserRoundPlus, Users } from "lucide-react"
import { toast } from "sonner"
import { compressImageToUploadLimit } from "@/app/lib/image-upload"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { TableSkeletonRows } from "@/components/admin/table-skeleton-rows"
import {
  ADMIN_BRANCH_KEY,
  getAdminBranch,
  type AdminBranch,
} from "@/app/lib/admin-branch"

type PatientRecord = {
  id: string
  name: string
  email: string | null
  phone: string | null
  birthdate: string | null
  sex: string | null
  branch: string
  photo_url: string | null
  created_at: string
  next_visit: string | null
}

type BirthdayPatient = { id: string; name: string; birthdate: string; phone: string | null; email: string | null }


const sexLabels: Record<string, string> = {
  female: "Female",
  male: "Male",
}

export default function PatientsPage() {
  const branches = useBranches()
  const branchLabel = (value: string) => branches.find(item => item.value === value)?.label ?? value
  const [branch, setBranch] = useState<AdminBranch>(() => getAdminBranch())
  const [patients, setPatients] = useState<PatientRecord[]>([])
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [dataCount, setDataCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [birthdate, setBirthdate] = useState("")
  const [sex, setSex] = useState("")
  const [occupation, setOccupation] = useState("")
  const [civilStatus, setCivilStatus] = useState("")
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [birthdatePickerOpen, setBirthdatePickerOpen] = useState(false)
  const [birthdayReportOpen, setBirthdayReportOpen] = useState(false)
  const [birthdayMonth, setBirthdayMonth] = useState(() => new Date())
  const [birthdayPatients, setBirthdayPatients] = useState<BirthdayPatient[]>([])
  const [birthdayLoading, setBirthdayLoading] = useState(false)
  const [greetingPatientId, setGreetingPatientId] = useState<string | null>(null)
  const [greetedPatientIds, setGreetedPatientIds] = useState<Set<string>>(() => new Set())
  const photoInputRef = useRef<HTMLInputElement>(null)

  const todayBirthdayKey = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()).replace("/", "-")

  const openBirthdayReport = async () => {
    setBirthdayReportOpen(true)
    setBirthdayLoading(true)
    try {
      const response = await fetch(`/api/admin/birthdays?branch=${encodeURIComponent(branch)}`, { cache: "no-store" })
      const result = await response.json()
      if (!response.ok || !Array.isArray(result.birthdays)) throw new Error(result.error || "Unable to load birthday report.")
      setBirthdayPatients(result.birthdays)
      setGreetedPatientIds(new Set<string>(result.birthdays
        .filter((patient: { birthday_greeting_year: number | null }) => patient.birthday_greeting_year === result.year)
        .map((patient: BirthdayPatient) => patient.id)))
    } catch (error) {
      console.error("Birthday report request failed", error)
      setBirthdayPatients([])
    } finally {
      setBirthdayLoading(false)
    }
  }

  const thisMonthBirthdays = birthdayPatients.filter(patient => {
    const parsed = parseISO(patient.birthdate)
    return isValid(parsed) && parsed.getMonth() === birthdayMonth.getMonth()
  })

  const sendBirthdayGreeting = async (patient: BirthdayPatient) => {
    if (!patient.email || greetingPatientId) return
    setGreetingPatientId(patient.id)
    try {
      const response = await fetch("/api/admin/birthdays/greet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId: patient.id, branch }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to send birthday greeting.")
      setGreetedPatientIds(current => new Set(current).add(patient.id))
      toast.success(result.alreadySent ? "Greeting already sent this year." : `Birthday greeting sent to ${patient.name}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to send birthday greeting.")
    } finally {
      setGreetingPatientId(null)
    }
  }

  useEffect(() => {
    const handleBranchStorage = (event: StorageEvent) => {
      if (event.key === ADMIN_BRANCH_KEY) setBranch(getAdminBranch())
      if (event.key === "patient-profile-refresh") setRefreshKey(current => current + 1)
    }
    const onRestore = (event: PageTransitionEvent) => {
      if (event.persisted) setRefreshKey(current => current + 1)
    }
    window.addEventListener("pageshow", onRestore)
    window.addEventListener("storage", handleBranchStorage)
    return () => {
      window.removeEventListener("storage", handleBranchStorage)
      window.removeEventListener("pageshow", onRestore)
    }
  }, [])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({
      page: String(page),
      limit: "10",
      branch,
    })
    if (search.trim()) params.set("search", search.trim())

    const loadPatients = async () => {
      try {
        const response = await fetch(`/api/admin/patient?${params.toString()}`, { cache: "no-store" })
        const result = await response.json()
        if (!response.ok || !Array.isArray(result.data) || !result.pagination) {
          throw new Error(result.error || "Unable to load patients.")
        }
        if (!active) return
        setPatients(result.data)
        setTotalPages(result.pagination.totalPages)
        setDataCount(result.pagination.total)
      } catch (error) {
        if (!active) return
        console.error("Unable to load patients", error)
        setPatients([])
        setTotalPages(0)
        setDataCount(0)
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadPatients()
    return () => {
      active = false
    }
  }, [branch, page, refreshKey, search])

  const handleCreatePatient = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim() || !email.trim() || !phone || !birthdate || !sex) {
      toast.error("Complete all required patient fields.")
      return
    }
    setIsSaving(true)

    try {
      const formData = new FormData()
      formData.set("name", name)
      formData.set("email", email)
      formData.set("phone", phone)
      formData.set("birthdate", birthdate)
      formData.set("sex", sex)
      formData.set("occupation", occupation)
      formData.set("civil_status", civilStatus)
      formData.set("branch", getAdminBranch())
      if (photo) formData.set("photo", await compressImageToUploadLimit(photo))

      const response = await fetch("/api/admin/patient", {
        method: "POST",
        body: formData,
      })
      const result = await response.json()
      if (!response.ok || !result.data) {
        throw new Error(result.error || "Unable to create patient.")
      }

      toast.success("Patient record created.")
      setName("")
      setEmail("")
      setPhone("")
      setBirthdate("")
      setSex("")
      setOccupation("")
      setCivilStatus("")
      setPhoto(null)
      setPhotoPreview(null)
      if (photoInputRef.current) photoInputRef.current.value = ""
      setDialogOpen(false)
      setPage(1)
      setSearch("")
      setIsLoading(true)
      setRefreshKey((current) => current + 1)
    } catch (error) {
      console.error("Unable to create patient", error)
      toast.error(error instanceof Error ? error.message : "Unable to create patient.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1600px] space-y-6 p-3 pt-6 sm:p-6 sm:pt-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
              <div>
                <h1 className="text-2xl font-bold text-foreground">Patient Directory</h1>
                <p className="mt-1 text-muted-foreground">
                  Patients registered at {branchLabel(branch)}. No login accounts are created.
                </p>
              </div>
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => void openBirthdayReport()}
              >
                <CalendarDays className="size-4" />
                Birthday Report
              </Button>
            </div>
            <Button
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => setDialogOpen(true)}
            >
              <UserRoundPlus className="size-4" />
              Add Patient
            </Button>
          </div>

          <Card className="flex-row items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-sm">
            <div>
              <p className="text-sm font-medium text-muted-foreground">
                PATIENTS AT {branchLabel(branch).toUpperCase()}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-foreground">
                {dataCount}
              </p>
            </div>
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Users className="size-5 text-muted-foreground" />
            </div>
          </Card>

          <Card className="flex flex-row flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-sm">
            <div className="relative w-full max-w-72">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoComplete="off"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                  setIsLoading(true)
                }}
                placeholder="Search patient name..."
                aria-label="Search patient name"
                className="pl-9"
              />
            </div>
            <span className="ml-auto text-sm text-muted-foreground">
              {dataCount} {dataCount === 1 ? "patient" : "patients"}
            </span>
          </Card>

          <Card className="gap-0 overflow-hidden rounded-lg border border-border bg-card p-0 shadow-sm">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Patient</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Birthdate</TableHead>
                  <TableHead>Sex</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Next visit</TableHead>
                  <TableHead>Added</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableSkeletonRows columns={8} rows={7} />
                ) : patients.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-28 text-center text-muted-foreground">
                      {search.trim() ? "No patients match your search." : "No patient records yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  patients.map((patient) => (
                    <TableRow key={patient.id} className="cursor-pointer hover:bg-muted/40">
                      <TableCell>
                        <Link
                          href={`/admin/patients/${encodeURIComponent(patient.id)}`}
                          className="flex items-center gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                            {patient.photo_url ? (
                              <Image
                                src={patient.photo_url}
                                alt=""
                                fill
                                unoptimized
                                className="object-cover"
                              />
                            ) : (
                              <UserRound className="size-4 text-muted-foreground" />
                            )}
                          </div>
                          <span className="font-medium text-foreground">{patient.name}</span>
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {patient.email || "Not provided"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {patient.phone || "Not provided"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {patient.birthdate
                          ? format(new Date(`${patient.birthdate}T00:00:00`), "MMM d, yyyy")
                          : "Not provided"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {patient.sex ? sexLabels[patient.sex] ?? patient.sex : "Not provided"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {branchLabel(patient.branch)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {patient.next_visit
                          ? format(new Date(patient.next_visit), "MMM d, yyyy · h:mm a")
                          : "Not scheduled"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(new Date(patient.created_at), "MMM d, yyyy")}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3">
              <span className="text-sm text-muted-foreground">
                Page {page} of {Math.max(totalPages, 1)}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPage((current) => Math.max(1, current - 1))
                    setIsLoading(true)
                  }}
                  disabled={page <= 1 || isLoading}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPage((current) => Math.min(totalPages, current + 1))
                    setIsLoading(true)
                  }}
                  disabled={page >= totalPages || isLoading}
                >
                  Next
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <Dialog open={birthdayReportOpen} onOpenChange={setBirthdayReportOpen}>
          <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Birthday report</DialogTitle>
              <DialogDescription>Birthdays in {format(birthdayMonth, "MMMM")} at {branchLabel(branch)}. Greetings are scheduled for 7 AM Philippine time on each patient’s birthday. Manual and automatic sends share the same yearly limit.</DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between gap-3">
              <Button variant="outline" size="sm" onClick={() => setBirthdayMonth(current => addMonths(current, -1))} aria-label="Previous month"><ChevronLeft className="size-4" />Previous</Button>
              <p className="font-semibold">{format(birthdayMonth, "MMMM yyyy")}</p>
              <Button variant="outline" size="sm" onClick={() => setBirthdayMonth(current => addMonths(current, 1))} aria-label="Next month">Next<ChevronRight className="size-4" /></Button>
            </div>
            <p className="text-sm text-muted-foreground">{thisMonthBirthdays.length} {thisMonthBirthdays.length === 1 ? "birthday" : "birthdays"}</p>
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader><TableRow><TableHead>Patient</TableHead><TableHead>Birthday</TableHead><TableHead>Phone</TableHead><TableHead>Email</TableHead><TableHead className="text-right">Greeting</TableHead></TableRow></TableHeader>
                <TableBody>
                  {birthdayLoading ? <TableRow><TableCell colSpan={5} className="py-12 text-center text-muted-foreground">Loading birthdays…</TableCell></TableRow>
                    : thisMonthBirthdays.length === 0 ? <TableRow><TableCell colSpan={5} className="py-12 text-center text-muted-foreground">No birthdays found for {format(birthdayMonth, "MMMM")}.</TableCell></TableRow>
                      : thisMonthBirthdays.map(patient => <TableRow key={patient.id}>
                        <TableCell className="font-medium">{patient.name}</TableCell>
                        <TableCell>{format(parseISO(patient.birthdate), "MMMM d")}</TableCell>
                        <TableCell className="text-muted-foreground">{patient.phone || "—"}</TableCell>
                        <TableCell className="text-muted-foreground">{patient.email || "—"}</TableCell>
                        <TableCell className="text-right">
                          {patient.birthdate.slice(5, 10) === todayBirthdayKey ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!patient.email || greetingPatientId !== null || greetedPatientIds.has(patient.id)}
                              onClick={() => void sendBirthdayGreeting(patient)}
                              title={!patient.email ? "This patient has no email address on file" : undefined}
                            >
                              <Send className="size-4" />
                              {greetedPatientIds.has(patient.id) ? "Sent" : greetingPatientId === patient.id ? "Sending…" : "Send greeting"}
                            </Button>
                          ) : <span className="text-sm text-muted-foreground">—</span>}
                        </TableCell>
                      </TableRow>)}
                </TableBody>
              </Table>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <form onSubmit={handleCreatePatient} className="space-y-5">
              <DialogHeader>
                <DialogTitle>Add Patient</DialogTitle>
                <DialogDescription>
                  Create a clinic record only. This will not create a schedule appointment.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="patient-name">Full name</Label>
                  <Input
                    className="w-full"
                    id="patient-name"
                    placeholder="e.g. Alex Santos"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    maxLength={120}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="patient-email">Email</Label>
                  <Input
                    className="w-full"
                    id="patient-email"
                    type="email"
                    placeholder="name@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    maxLength={254}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="patient-phone">Phone number</Label>
                  <Input
                    className="w-full"
                    id="patient-phone"
                    type="tel"
                    placeholder="e.g. 09171234567"
                    min="0"
                    step="1"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="patient-birthdate">Birthdate</Label>
                  <Popover open={birthdatePickerOpen} onOpenChange={setBirthdatePickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        id="patient-birthdate"
                        type="button"
                        variant="outline"
                        aria-required="true"
                        aria-label="Choose patient birthdate"
                        className="w-full justify-start text-left font-normal"
                      >
                        <CalendarDays className="size-4" />
                        {birthdate
                          ? format(new Date(`${birthdate}T12:00:00`), "PPP")
                          : <span className="text-muted-foreground">Choose a birthdate</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={birthdate ? new Date(`${birthdate}T12:00:00`) : undefined}
                        disabled={{ after: new Date() }}
                        captionLayout="dropdown"
                        startMonth={new Date(new Date().getFullYear() - 120, 0)}
                        endMonth={new Date()}
                        onSelect={(date) => {
                          if (date) setBirthdate(format(date, "yyyy-MM-dd"))
                          setBirthdatePickerOpen(false)
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="patient-sex">Sex</Label>
                  <Select value={sex} required onValueChange={setSex}>
                    <SelectTrigger id="patient-sex" className="w-full">
                      <SelectValue placeholder="Select sex" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="male">Male</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="patient-occupation">Occupation</Label>
                  <Input id="patient-occupation" className="w-full" value={occupation} onChange={(event) => setOccupation(event.target.value)} maxLength={120} placeholder="e.g. Teacher" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="patient-civil-status">Civil status</Label>
                  <Select value={civilStatus} onValueChange={setCivilStatus}>
                    <SelectTrigger id="patient-civil-status" className="w-full"><SelectValue placeholder="Select civil status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single">Single</SelectItem>
                      <SelectItem value="married">Married</SelectItem>
                      <SelectItem value="widowed">Widowed</SelectItem>
                      <SelectItem value="divorced">Divorced</SelectItem>
                      <SelectItem value="separated">Separated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="patient-photo">Photo</Label>
                  <Input
                    ref={photoInputRef}
                    className="w-full"
                    id="patient-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null
                      if (file && file.size > 5 * 1024 * 1024) {
                        toast.error("Patient photo must be 5 MB or smaller.")
                        event.target.value = ""
                        setPhoto(null)
                        setPhotoPreview(null)
                        return
                      }
                      if (file && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                        toast.error("Choose a JPEG, PNG, or WebP photo.")
                        event.target.value = ""
                        setPhoto(null)
                        setPhotoPreview(null)
                        return
                      }
                      setPhoto(file)
                      setPhotoPreview(null)
                      if (file) {
                        const reader = new FileReader()
                        reader.onload = () => {
                          if (photoInputRef.current?.files?.[0] === file && typeof reader.result === "string") {
                            setPhotoPreview(reader.result)
                          }
                        }
                        reader.readAsDataURL(file)
                      }
                    }}
                  />
                  {photoPreview && (
                    <button
                      type="button"
                      onClick={() => setPhotoPreviewOpen(true)}
                      aria-label="View patient photo full screen"
                      className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted/50"
                    >
                      <Image
                        src={photoPreview}
                        alt="Selected patient photo preview"
                        width={64}
                        height={64}
                        unoptimized
                        className="size-16 rounded-md object-cover"
                      />
                      <span className="min-w-0 truncate text-sm text-muted-foreground">
                        {photo?.name} · Click to view full screen
                      </span>
                    </button>
                  )}
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ImagePlus className="size-3.5" />
                    Optional · JPEG, PNG, or WebP up to 5 MB{photo ? ` · ${photo.name}` : ""}
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? "Saving..." : "Create Patient"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <Dialog open={photoPreviewOpen} onOpenChange={setPhotoPreviewOpen}>
          <DialogContent className="h-[90vh] w-[calc(100vw-2rem)] max-w-none border-0 bg-black p-2 sm:h-[95vh] sm:w-[95vw]">
            <DialogTitle className="sr-only">Patient photo preview</DialogTitle>
            {photoPreview && (
              <div className="relative h-full w-full">
                <Image
                  src={photoPreview}
                  alt="Full-size patient photo preview"
                  fill
                  unoptimized
                  className="object-contain"
                />
              </div>
            )}
          </DialogContent>
        </Dialog>
      </SidebarInset>
    </SidebarProvider>
  )
}
