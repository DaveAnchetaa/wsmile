import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../../patient/access"
import { writeAuditLog } from "../../audit/write"

const statuses = new Set(["pending", "unpaid", "paid", "overdue"])
const paymentMethods = new Set(["unpaid", "cash", "gcash", "credit_card", "debit_card", "bank_transfer", "other"])

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const body = await request.json().catch(() => null) as { bill?: unknown; status?: unknown; payment_method?: unknown; other_method?: unknown } | null
    const bill = body?.bill === null || body?.bill === "" ? null : Number(body?.bill)
    const status = typeof body?.status === "string" ? body.status : ""
    const paymentMethod = typeof body?.payment_method === "string" ? body.payment_method : ""
    if ((bill !== null && (!Number.isFinite(bill) || bill < 0 || bill > 9999999999.99)) || !statuses.has(status) || !paymentMethods.has(paymentMethod)) {
      return NextResponse.json({ success: false, error: "Enter a valid amount, status, and payment method." }, { status: 400 })
    }
    if (status === "paid" && (bill === null || paymentMethod === "unpaid")) {
      return NextResponse.json({ success: false, error: "Enter the amount and payment method before marking the invoice paid." }, { status: 400 })
    }
    const otherMethod = typeof body?.other_method === "string" ? body.other_method.trim() : ""
    if (paymentMethod === "other" && (!otherMethod || otherMethod.length > 80 || /[\r\n]/.test(otherMethod))) {
      return NextResponse.json({ success: false, error: "Specify a payment method of up to 80 characters." }, { status: 400 })
    }
    const recordedMethod = paymentMethod === "other" ? `Other: ${otherMethod}` : paymentMethod
    const { data: invoice, error } = await supabaseAdmin.from("clinic_billing")
      .update({ bill, status, payment_method: recordedMethod, updated_at: new Date().toISOString() })
      .eq("id", id).select("id, appointment_id, bill, status, payment_method, created_at, updated_at").maybeSingle()
    if (error) throw error
    if (!invoice) return NextResponse.json({ success: false, error: "Invoice not found." }, { status: 404 })
    const { data: appointment, error: appointmentError } = await supabaseAdmin.from("clinic_appointment")
      .select("id, clinic_patient_id, treatment, appointment_date").eq("id", invoice.appointment_id).single()
    if (appointmentError) throw appointmentError
    const { data: patient, error: patientError } = await supabaseAdmin.from("clinic_patient")
      .select("name, email, photo_path").eq("id", appointment.clinic_patient_id).single()
    if (patientError) throw patientError
    await writeAuditLog({ actorId: access.userId, action: "PATCH", resource: "invoice", recordId: invoice.id, recordName: patient.name, details: { status, paymentMethod, bill } })
    let image: string | null = null
    if (patient.photo_path) {
      const { data: signed, error: photoError } = await supabaseAdmin.storage.from("patient-photos").createSignedUrl(patient.photo_path, 60 * 60)
      if (photoError) console.error("Unable to sign billing patient photo", photoError)
      else image = signed.signedUrl
    }
    return NextResponse.json({ success: true, data: {
      ...invoice,
      bill: invoice.bill === null ? null : Number(invoice.bill),
      clinic_patient_id: appointment.clinic_patient_id,
      patient: { name: patient.name, email: patient.email, image },
      appointment: { treatment: appointment.treatment, appointment_date: appointment.appointment_date },
    } })
  } catch (error) {
    console.error("Unable to update invoice", error)
    return NextResponse.json({ success: false, error: "Unable to update invoice." }, { status: 500 })
  }
}
