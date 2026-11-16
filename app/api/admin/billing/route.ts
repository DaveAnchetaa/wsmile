import { auth } from "@/app/lib/auth"
import { PaymentReceiptEmail } from "@/components/resend/payment-receipt"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { logAdminAction } from "@/app/api/admin/audit-log"
import { Resend } from "resend"

function paymentMethodLabel(value: string) {
    const labels: Record<string, string> = {
        cash: "Cash",
        gcash: "GCash",
        credit_card: "Credit card",
        debit_card: "Debit card",
        bank_transfer: "Bank transfer",
        other: "Other",
    }
    return labels[value] ?? "Other"
}

function displayDate(value: string | null | undefined, fallback: string) {
    if (!value) return fallback
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return fallback
    return new Intl.DateTimeFormat("en-PH", {
        dateStyle: "long",
        timeZone: "Asia/Manila",
    }).format(date)
}

async function requireAdmin() {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session) return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 })
    if (session.user.role !== "admin") return NextResponse.json({ success: false, error: "Forbidden." }, { status: 403 })
    return null
}

export async function GET(request: Request) {
    try {
        const denied = await requireAdmin()
        if (denied) return denied
        const branch = new URL(request.url).searchParams.get("branch")?.trim()
        if (!branch || !["sm", "gateway"].includes(branch)) {
            return NextResponse.json({ success: false, error: "A valid branch is required." }, { status: 400 })
        }
        const { data, error } = await supabaseAdmin
            .from("billing")
            .select("*, patient_user:user!billing_patient_id_user_id_fk(id, name, email, image), clinic_patient:clinic_patient!billing_clinic_patient_id_clinic_patient_id_fk(id, name, email, birthdate), appointment:appointment!billing_appointment_id_appointment_id_fk!inner(*)")
            .eq("appointment.branch", branch)
            .neq("appointment.status", "pending")
            .order("created_at", { ascending: true })

        if (error) {
            console.error("GET /api/admin/billing query failed", {
                branch,
                code: error.code,
                message: error.message,
                details: error.details,
                hint: error.hint,
            })
            return NextResponse.json(
                { success: false, error: "Unable to load billing records." },
                { status: 500 },
            )
        }

        const billingRecords = (data ?? []).map((record) => {
            const userPatient = Array.isArray(record.patient_user) ? record.patient_user[0] : record.patient_user
            const clinicPatient = Array.isArray(record.clinic_patient) ? record.clinic_patient[0] : record.clinic_patient
            const patient = clinicPatient ?? userPatient
            if (!patient) throw new Error(`Billing record ${record.id} is missing patient information.`)
            return { ...record, patient: { ...patient, image: patient.image ?? null } }
        })

        return NextResponse.json({
            success: true,
            data: billingRecords
        }, { status: 200 })
    } catch (error) {
        console.error("GET /api/admin/billing failed", error)

        return NextResponse.json(
            { success: false, error: "Unable to load billing records." },
            { status: 500 },
        )
    }
}

export async function PATCH(request: Request) {
    try {
        const denied = await requireAdmin()
        if (denied) return denied
        const body = await request.json()
        const id = typeof body.id === "string" ? body.id.trim() : ""
        const status = typeof body.status === "string" ? body.status.trim().toLowerCase() : ""
        const allowedStatuses = ["pending", "unpaid", "paid", "overdue"]
        const allowedPaymentMethods = ["unpaid", "cash", "gcash", "credit_card", "debit_card", "bank_transfer", "other"]
        const paymentMethod = typeof body.payment_method === "string" ? body.payment_method.trim().toLowerCase() : undefined
        const bill = body.bill === null || body.bill === "" ? null : Number(body.bill)

        if (!id || !allowedStatuses.includes(status) || !paymentMethod || !allowedPaymentMethods.includes(paymentMethod) || (status === "paid" && paymentMethod === "unpaid") || (bill !== null && (!Number.isFinite(bill) || bill < 0))) {
            return NextResponse.json({ success: false, error: "Invalid billing update." }, { status: 400 })
        }
        if (status === "paid" && bill === null) {
            return NextResponse.json({ success: false, error: "Enter the amount before marking this invoice paid." }, { status: 400 })
        }

        const { data: existing, error: existingError } = await supabaseAdmin
            .from("billing")
            .select("status, paid_at, clinic_patient_id")
            .eq("id", id)
            .maybeSingle()

        if (existingError) throw existingError
        if (!existing) return NextResponse.json({ success: false, error: "Billing record not found." }, { status: 404 })

        const updates: { bill: number | null; status: string; paid_at: string | null; payment_method: string } = {
            bill,
            status,
            paid_at: status === "paid" ? existing.paid_at ?? new Date().toISOString() : null,
            payment_method: paymentMethod,
        }

        const { data, error } = await supabaseAdmin
            .from("billing")
            .update(updates)
            .eq("id", id)
            .select("*, patient_user:user!billing_patient_id_user_id_fk(id, name, email, image), clinic_patient:clinic_patient!billing_clinic_patient_id_clinic_patient_id_fk(id, name, email, birthdate), appointment:appointment!billing_appointment_id_appointment_id_fk(*)")
            .single()

        if (error) throw error

        await logAdminAction(`Updated billing ${id} (${status})`, data.patient_id ?? null)

        let receiptEmailSent: boolean | undefined
        if (status === "paid" && existing.status?.toLowerCase() !== "paid") {
            receiptEmailSent = false
            try {
                const apiKey = process.env.RESEND_API_KEY
                const userPatient = Array.isArray(data.patient_user) ? data.patient_user[0] : data.patient_user
                const clinicPatient = Array.isArray(data.clinic_patient) ? data.clinic_patient[0] : data.clinic_patient
                const patient = clinicPatient ?? userPatient
                const appointment = Array.isArray(data.appointment) ? data.appointment[0] : data.appointment
                if (!apiKey) throw new Error("RESEND_API_KEY is not configured")
                if (!patient?.email) throw new Error("Patient email address not found")
                if (data.bill === null || data.bill === undefined || !Number.isFinite(Number(data.bill))) {
                    throw new Error("The paid billing record has no valid amount")
                }

                const amountPaid = new Intl.NumberFormat("en-PH", {
                    style: "currency",
                    currency: "PHP",
                    minimumFractionDigits: 2,
                }).format(Number(data.bill))
                const result = await new Resend(apiKey).emails.send({
                    from: "White Smile <noreply@whitesmile2000.com>",
                    to: patient.email,
                    subject: `Your White Smile payment receipt · ${amountPaid}`,
                    react: PaymentReceiptEmail({
                        patientName: patient.name || "there",
                        receiptNumber: id,
                        amountPaid,
                        paymentMethod: paymentMethodLabel(paymentMethod),
                        paidAt: displayDate(data.paid_at, "Today"),
                        service: appointment?.treatment || "Dental appointment",
                        appointmentDate: displayDate(appointment?.appointment_date, "Not specified"),
                    }),
                })
                if (result.error) throw result.error
                receiptEmailSent = true
            } catch (emailError) {
                console.error("Payment receipt email failed", emailError)
            }
        }

        return NextResponse.json({ success: true, data, ...(receiptEmailSent !== undefined ? { receiptEmailSent } : {}) }, { status: 200 })
    } catch (error) {
        console.error(error)
        return NextResponse.json({ success: false, error: "Unable to update billing record." }, { status: 500 })
    }
}
