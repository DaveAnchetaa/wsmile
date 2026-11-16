import { supabase } from "@/utils/supabase/client";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    const searchParams = req.nextUrl.searchParams;

    const page = Number(searchParams.get("page")) || 1
    const limit = Number(searchParams.get("limit")) || 10
    const savedBranch = searchParams.get("branch")

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    try {
        const { data, error, count } = await supabase
            .from("appointment")
            .select(`*,
                patient:user!appointment_patient_id_user_id_fk (*),
                doctor:user!appointment_doctor_user_id_fk (*)`,
                { count: "exact" })
            .eq("branch", savedBranch)
            .order("created_at", { ascending: true })
            .range(from, to)

        if (error) {
            console.error("Unable to load patient appointments", error)
            return NextResponse.json(
                { success: false, error: "Unable to load patient appointments." },
                { status: 500 }
            );
        }

        return NextResponse.json({
            success: true,
            data,
            pagination: {
                page,
                limit,
                total: count,
                totalPages: Math.ceil((count || 0) / limit),
            }
        }, { status: 200 })
    } catch (error) {
        console.error("Unable to load patient appointments", error);

        return NextResponse.json(
            { success: false, error: "Unable to load patient appointments." },
            { status: 500 }
        );
    }
}