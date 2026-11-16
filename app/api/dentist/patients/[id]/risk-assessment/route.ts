import { auth } from "@/app/lib/auth"
import { dentistCanAccessPatient } from "../access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { randomUUID } from "crypto"
import { NextResponse } from "next/server"

const levels = ["low", "moderate", "high", "extreme"] as const
const cambraIndicators = ["New cavity or dentin lesion (radiographic)", "New white spot lesion on smooth surface", "New non-cavitated enamel lesion (radiographic)", "Restoration in past 3 years (new patient) or past year (established)"]
const cambraRisks = ["Heavy plaque on teeth", "Frequent snacking (>3 times daily)", "Hyposalivatory medication", "Reduced salivary flow (measured)", "Deep pits and fissures", "Recreational drug use", "Exposed tooth roots", "Orthodontic appliance"]
const cambraProtection = ["Fluoridated water", "Fluoride toothpaste once daily", "Fluoride toothpaste twice daily or more", "5,000 ppm fluoride toothpaste", "Fluoride varnish in past 6 months", "0.05% sodium fluoride rinse daily", "0.12% chlorhexidine rinse one week monthly", "Normal salivary function"]
const pembraRisks = ["Current tobacco use", "Vaping", "Diabetes", "Poor plaque control", "History of periodontitis", "Family history of early tooth loss", "Missed periodontal maintenance"]
const periodontalTeeth = [17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37]
const periodontalSites = ["MB", "B", "DB", "ML", "L", "DL"]

function optionalNumber(value: unknown, min: number, max: number) {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max)
}

function stringList(value: unknown, allowed: string[]) {
  return Array.isArray(value) && value.length <= allowed.length && value.every((item) => typeof item === "string" && allowed.includes(item))
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { id } = await params
  try {
    if (!(await dentistCanAccessPatient(session.user.id, id))) return NextResponse.json({ error: "Patient not found" }, { status: 404 })
    const { data, error } = await supabaseAdmin.from("patient_risk_assessment").select("*").eq("patient_id", id).order("created_at", { ascending: false }).limit(20)
    if (error) throw error
    const assessments = (data ?? []).map((assessment) => ({
      ...assessment,
      recommendations: ((assessment.recommendations ?? []) as ({ text: string; dueDate: string | null; status: "open" | "completed"; completedAt: string | null } | string)[]).map((item) => typeof item === "string" ? { text: item, dueDate: null, status: "open" as const, completedAt: null } : item),
    }))
    return NextResponse.json({ assessments })
  } catch (error) {
    console.error("Unable to load patient risk assessments", error)
    return NextResponse.json({ error: "Unable to load risk assessment" }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { id } = await params
  try {
    if (!(await dentistCanAccessPatient(session.user.id, id))) return NextResponse.json({ error: "Patient not found" }, { status: 404 })
    const body = await request.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid assessment payload." }, { status: 400 })
    const cambra = body.cambraFindings
    const pembra = body.pembraFindings
    const recommendations = body.recommendations
    const valid = levels.includes(body.cambraRisk) && levels.includes(body.pembraRisk) && levels.includes(body.overallRisk)
      && cambra && stringList(cambra.diseaseIndicators, cambraIndicators) && stringList(cambra.riskFactors, cambraRisks) && stringList(cambra.protectiveFactors, cambraProtection)
      && pembra && stringList(pembra.riskFactors, pembraRisks)
      && Array.isArray(pembra.siteMeasurements) && pembra.siteMeasurements.length === 168 && new Set(pembra.siteMeasurements.map((site: Record<string, unknown>) => `${site.tooth}-${site.site}`)).size === 168 && pembra.siteMeasurements.every((site: Record<string, unknown>) => periodontalTeeth.includes(Number(site.tooth)) && periodontalSites.includes(String(site.site)) && optionalNumber(site.pocketDepth, 0, 20) && optionalNumber(site.recession, 0, 20) && (site.bleeding === null || typeof site.bleeding === "boolean"))
      && optionalNumber(pembra.missingTeethDuePeriodontitis, 0, 28) && optionalNumber(pembra.boneLossAgeRatio, 0, 10) && optionalNumber(pembra.cigarettesPerDay, 0, 100)
      && (pembra.diabetes === null || typeof pembra.diabetes === "boolean") && (pembra.familyHistory === null || typeof pembra.familyHistory === "boolean")
      && Array.isArray(recommendations) && recommendations.length > 0 && recommendations.length <= 12 && recommendations.every((item: Record<string, unknown>) => typeof item.text === "string" && item.text.trim().length > 0 && item.text.length <= 500 && (item.dueDate === null || (typeof item.dueDate === "string" && !Number.isNaN(Date.parse(item.dueDate)))) && item.status === "open" && item.completedAt === null)
      && typeof body.published === "boolean" && (body.clinicianNotes === null || (typeof body.clinicianNotes === "string" && body.clinicianNotes.length <= 2000))
    if (!valid) return NextResponse.json({ error: "Complete the risk levels, structured findings, and at least one recommendation." }, { status: 400 })

    const { data, error } = await supabaseAdmin.from("patient_risk_assessment").insert({
      id: `risk-${randomUUID()}`, patient_id: id, assessed_by: session.user.id,
      cambra_risk: body.cambraRisk, pembra_risk: body.pembraRisk, overall_risk: body.overallRisk,
      cambra_findings: cambra, pembra_findings: pembra,
      recommendations: recommendations.map((item: { text: string; dueDate: string | null }) => ({ text: item.text.trim(), dueDate: item.dueDate, status: "open", completedAt: null })),
      clinician_notes: typeof body.clinicianNotes === "string" ? body.clinicianNotes.trim() || null : null,
      published: body.published, ruleset: "cambra123-periodontal-pra-v1",
    }).select().single()
    if (error) throw error
    return NextResponse.json({ assessment: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to save patient risk assessment", error)
    return NextResponse.json({ error: "Unable to save risk assessment" }, { status: 500 })
  }
}
