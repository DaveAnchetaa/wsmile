import { supabase } from "@/utils/supabase/client";
import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/app/api/admin/audit-log";
import { AppointmentConfirmationEmail } from "@/components/resend/appointment-confirmation";
import { Resend } from "resend";
import { getAppointmentFee } from "@/app/lib/appointment-pricing"
import { DAILY_APPOINTMENT_LIMIT, isDailyAppointmentLimitError } from "@/app/lib/appointment-capacity"
import { isWithinClinicAppointmentHours } from "@/app/lib/appointment-hours"

export async function GET(req: NextRequest) {
    const today = new Date();
    const searchParams = req.nextUrl.searchParams
    const savedBranch = searchParams.get("branch")
    const start = searchParams.get("start")
    const end = searchParams.get("end")

    const startOfDay = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
    );

    const endOfDay = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() + 1
    );

    try {
        let query = supabase
            .from("appointment")
            .select("*, patient_user:user!appointment_patient_id_user_id_fk(id, name, email, image, birthdate), clinic_patient:clinic_patient!appointment_clinic_patient_id_clinic_patient_id_fk(id, name, email, birthdate), doctor:user!appointment_doctor_user_id_fk(*)")
            .eq("branch", savedBranch)

        if (start && end) {
            query = query.lt("appointment_date", end).gte("appointment_date", start)
        } else {
            query = query.lt("appointment_date", endOfDay.toISOString())
                .gte("appointment_date", startOfDay.toISOString())
                .limit(5)
        }

        const { data, error } = await query.order("appointment_date", { ascending: true })

        if (error) {
            console.error("Unable to load appointments", error)
            return NextResponse.json(
                { success: false, error: "Unable to load appointments." },
                { status: 500 }
            );
        }

        const normalizedAppointments = (data ?? []).map((appointment) => {
            const userPatient = Array.isArray(appointment.patient_user)
                ? appointment.patient_user[0]
                : appointment.patient_user;
            const clinicPatient = Array.isArray(appointment.clinic_patient)
                ? appointment.clinic_patient[0]
                : appointment.clinic_patient;
            const patient = clinicPatient ?? userPatient;

            if (!patient) {
                throw new Error(`Appointment ${appointment.id} is missing patient information.`)
            }

            return {
                ...appointment,
                patient: { ...patient, image: patient.image ?? null },
            }
        })

        return NextResponse.json({
            success: true,
            data: normalizedAppointments,
        }, { status: 200 })
    } catch (error) {
        console.error("Unable to load appointments", error);

        return NextResponse.json(
            { success: false, error: "Unable to load appointments." },
            { status: 500 }
        );
    }
}

export async function POST(req: Request) {
    const body = await req.json()
    const patient_id = typeof body.patient_id === "string" ? body.patient_id.trim() : ""
    const clinic_patient_id = typeof body.clinic_patient_id === "string" ? body.clinic_patient_id.trim() : ""
    const doctor = typeof body.doctor === "string" ? body.doctor.trim() : ""
    const branch = typeof body.branch === "string" ? body.branch.trim() : ""
    const appointment_date = body.appointment_date || null
    const treatment = typeof body.treatment === "string" ? body.treatment.trim() : ""
    const method = typeof body.method === "string" ? body.method.trim() : ""
    const allowedPriorities = ["urgent", "critical", "moderate", "routine"]
    const priority = typeof body.priority === "string" ? body.priority.trim().toLowerCase() : "routine"
    try {
        if ((!patient_id && !clinic_patient_id) || (patient_id && clinic_patient_id) || !doctor || !branch || !appointment_date) {
            return NextResponse.json(
                { success: false, error: "Patient, dentist, branch, and appointment date are required." },
                { status: 400 }
            )
        }

        if (!isWithinClinicAppointmentHours(appointment_date)) {
            return NextResponse.json(
                { success: false, error: "Appointments must be scheduled between 7:00 AM and 7:00 PM." },
                { status: 400 }
            )
        }

        if (!allowedPriorities.includes(priority)) {
            return NextResponse.json(
                { success: false, error: "Priority must be urgent, critical, moderate, or routine." },
                { status: 400 }
            )
        }

        const { data, error } = await supabase
            .from("appointment")
            .insert({
                id: `apt-${randomUUID().split("-")[0]}`,
                patient_id: patient_id || null,
                clinic_patient_id: clinic_patient_id || null,
                appointment_date,
                branch,
                doctor,
                treatment: treatment || null,
                method: method || null,
                status: "pending",
                priority,
            })
            .select()
            .single()

        if (error) {
            if (isDailyAppointmentLimitError(error)) {
                return NextResponse.json(
                    { success: false, error: `This date is fully booked. The clinic accepts up to ${DAILY_APPOINTMENT_LIMIT} appointments per day.` },
                    { status: 409 }
                )
            }
            throw error
        }
        await logAdminAction("Added appointment", patient_id || null)

        const { error: errorBilling } = await supabase
            .from("billing")
            .insert({
                id: `ws-${randomUUID().split("-")[0]}`,
                patient_id: patient_id || null,
                clinic_patient_id: clinic_patient_id || null,
                appointment_id: data?.id,
                bill: getAppointmentFee(treatment) === null ? null : String(getAppointmentFee(treatment)),
                status: "pending",
                payment_method: "unpaid",
            })


        if (errorBilling) throw errorBilling

        return NextResponse.json({
            success: true,
            message: "Appointment booked successfully.",
            data
        }, { status: 200 })
    } catch (error) {
        console.log(error);

        return NextResponse.json(
            { success: false },
            { status: 400 }
        );
    }
}

export async function PATCH(req: Request) {
    const body = await req.json()
    const id = typeof body.id === "string" ? body.id.trim() : ""
    const doctor = typeof body.doctor === "string" ? body.doctor.trim() : ""
    const branch = typeof body.branch === "string" ? body.branch.trim() : ""
    const appointment_date = body.appointment_date || null
    const status = typeof body.status === "string" ? body.status.trim().toLowerCase() : ""
    const method = typeof body.method === "string" ? body.method.trim().toLowerCase() : ""
    const treatment = typeof body.treatment === "string" ? body.treatment.trim().toLowerCase() : ""
    const allowedStatuses = ["pending", "confirmed", "in_progress", "completed", "cancelled", "rescheduled", "no_show"]
    const allowedMethods = ["in-person", "online"]
    const allowedPriorities = ["urgent", "critical", "moderate", "routine"]
    const priority = typeof body.priority === "string" ? body.priority.trim().toLowerCase() : ""

    const statusMessages: Record<string, string> = {
        pending: "Appointment marked as pending.",
        confirmed: "Appointment confirmed.",
        in_progress: "Appointment marked as in progress.",
        completed: "Appointment marked as completed.",
        cancelled: "Appointment cancelled.",
        rescheduled: "Appointment rescheduled successfully.",
        no_show: "Appointment marked as a No Show.",
    }

    try {
        if (!id || !doctor || !branch || !appointment_date || !allowedStatuses.includes(status) || !allowedMethods.includes(method) || !allowedPriorities.includes(priority)) {
            return NextResponse.json(
                { success: false, error: "Dentist, appointment date, status, and priority are required." },
                { status: 400 }
            )
        }

        if (!isWithinClinicAppointmentHours(appointment_date)) {
            return NextResponse.json(
                { success: false, error: "Appointments must be scheduled between 7:00 AM and 7:00 PM." },
                { status: 400 }
            )
        }

        const { data: previous, error: previousError } = await supabase
            .from("appointment")
            .select("status, patient_id, clinic_patient_id, treatment")
            .eq("id", id)
            .eq("branch", branch)
            .maybeSingle()
        if (previousError) throw previousError
        if (!previous) return NextResponse.json({ success: false, error: "Appointment not found." }, { status: 404 })

        const { data, error } = await supabase
            .from("appointment")
            .update({ doctor, treatment, appointment_date, status, method, priority })
            .eq("id", id)
            .eq("branch", branch)
            .select()
            .single()

        if (error) {
            if (isDailyAppointmentLimitError(error)) {
                return NextResponse.json(
                    { success: false, error: `This date is fully booked. The clinic accepts up to ${DAILY_APPOINTMENT_LIMIT} appointments per day.` },
                    { status: 409 }
                )
            }
            throw error
        }

        const fee = getAppointmentFee(data.treatment)
        if (fee !== null && previous.treatment?.trim().toLowerCase() !== data.treatment?.trim().toLowerCase()) {
            const { data: billingRecord, error: billingLookupError } = await supabase.from("billing")
                .select("id, status").eq("appointment_id", id).order("created_at", { ascending: true }).limit(1).maybeSingle()
            if (billingLookupError) throw billingLookupError
            if (billingRecord?.status.toLowerCase() !== "paid") {
                const { error: billingError } = billingRecord
                    ? await supabase.from("billing").update({ bill: String(fee) }).eq("id", billingRecord.id)
                    : await supabase.from("billing").insert({
                        id: `ws-${randomUUID().split("-")[0]}`,
                        patient_id: data.patient_id,
                        clinic_patient_id: data.clinic_patient_id,
                        appointment_id: id,
                        bill: String(fee),
                        status: "pending",
                        payment_method: "unpaid",
                    })
                if (billingError) throw billingError
            }
        }

        await logAdminAction(`Updated appointment${data.status ? ` (${data.status})` : ""}`, data.patient_id ?? null)

        let confirmationEmailSent: boolean | undefined
        if (status === "confirmed" && previous.status !== "confirmed") {
            const apiKey = process.env.RESEND_API_KEY
            if (!apiKey) {
                confirmationEmailSent = false
                console.error("Appointment confirmed, but RESEND_API_KEY is not configured")
            } else {
                try {
                    const patientQuery = data.clinic_patient_id
                        ? supabase.from("clinic_patient").select("name, email").eq("id", data.clinic_patient_id)
                        : supabase.from("user").select("name, email").eq("id", data.patient_id)
                    const { data: patient, error: patientError } = await patientQuery.maybeSingle()
                    if (patientError) throw patientError
                    if (!patient?.email) throw new Error("Patient email address not found")

                    const when = new Intl.DateTimeFormat("en-PH", {
                        dateStyle: "full", timeStyle: "short", timeZone: "Asia/Manila",
                    }).format(new Date(data.appointment_date))
                    const result = await new Resend(apiKey).emails.send({
                        from: "White Smile <noreply@whitesmile2000.com>",
                        to: patient.email,
                        subject: "Your White Smile appointment is confirmed",
                        react: AppointmentConfirmationEmail({
                            patientName: patient.name || "there",
                            appointmentDate: when,
                            branch: data.branch,
                            treatment: data.treatment || "Dental appointment",
                        }),
                    })
                    if (result.error) throw result.error
                    confirmationEmailSent = true
                } catch (emailError) {
                    confirmationEmailSent = false
                    console.error("Appointment confirmation email failed", emailError)
                }
            }
        }

        return NextResponse.json({
            success: true,
            message: "Appointment updated successfully.",
            data,
            ...(confirmationEmailSent !== undefined ? { confirmationEmailSent } : {}),
        }, { status: 200 })
    } catch (error) {
        console.error(error)
        return NextResponse.json(
            { success: false, error: "Unable to update appointment." },
            { status: 500 }
        )
    }
}
