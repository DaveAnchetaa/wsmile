import Link from "next/link"
import { ArrowLeft, BadgeCheck } from "lucide-react"
import { AppNavbar } from "@/components/nav-menu"
import { TeethViewer } from "@/components/dental-simulation/teeth-viewer"

export default function DentistSimulationPage() {
  return <div className="min-h-screen bg-[#f0f0f0]">
    <AppNavbar />
    <main className="mx-auto max-w-[1800px] px-4 pb-6 pt-7 sm:px-7 sm:pt-8">
      <header className="mb-6 flex items-center gap-3 sm:mb-8">
        <Link href="/dentist/patients" aria-label="Back to patients" className="grid size-9 shrink-0 place-items-center rounded-full text-slate-700 transition hover:bg-black/5"><ArrowLeft className="size-6" /></Link>
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-[#111318] sm:text-[30px]">3D Dental Simulation</h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-medium text-emerald-700"><BadgeCheck className="size-3.5" /> Interactive model</span>
          </div>
          <p className="mt-1 text-sm text-slate-600"><span>Patient ID: <span className="font-medium text-rose-600">PID-778919</span></span><span className="mx-2 text-slate-400">•</span>Patient: Marcus Chen</p>
        </div>
      </header>
      <TeethViewer />
    </main>
  </div>
}
