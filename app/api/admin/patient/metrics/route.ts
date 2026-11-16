import { supabase } from "@/utils/supabase/client";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    const branch = req.nextUrl.searchParams.get("branch");

    if (!branch) {
        return NextResponse.json({ success: false, error: "Branch is required" }, { status: 400 });
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    try {
        const { data, error } = await supabase
            .from("appointment")
            .select("patient_id, appointment_date, status, patient:user!appointment_patient_id_user_id_fk(created_at)")
            .eq("branch", branch);

        if (error) {
            console.log(error);
            return NextResponse.json({ success: false }, { status: 400 });
        }

        const appointments = data ?? [];
        const patientAppointments = new Map<string, number>();
        const newPatients = new Set<string>();

        for (const appointment of appointments) {
            patientAppointments.set(
                appointment.patient_id,
                (patientAppointments.get(appointment.patient_id) ?? 0) + 1,
            );

            const patient = appointment.patient as
                | { created_at?: string }
                | { created_at?: string }[]
                | null;
            const createdAt = Array.isArray(patient)
                ? patient[0]?.created_at
                : patient?.created_at;
            if (createdAt && new Date(createdAt) >= startOfMonth) {
                newPatients.add(appointment.patient_id);
            }
        }

        const returningPatients = [...patientAppointments.values()].filter((count) => count > 1).length;
        const totalPatients = patientAppointments.size;

        return NextResponse.json({
            success: true,
            metrics: {
                newPatients: newPatients.size,
                appointmentsToday: appointments.filter(({ appointment_date }) => {
                    if (!appointment_date) return false;
                    const visit = new Date(appointment_date);
                    return visit >= startOfToday && visit < startOfTomorrow;
                }).length,
                retentionRate: totalPatients === 0 ? 0 : (returningPatients / totalPatients) * 100,
                completionRate: appointments.length === 0
                    ? 0
                    : (appointments.filter(({ status }) => status === "completed").length / appointments.length) * 100,
                urgentAlerts: appointments.filter(({ status }) => status === "cancelled" || status === "no_show").length,
            },
        });
    } catch (error) {
        console.log(error);
        return NextResponse.json({ success: false }, { status: 400 });
    }
}