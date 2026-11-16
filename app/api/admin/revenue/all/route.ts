import { supabase } from "@/utils/supabase/client"
import { NextRequest, NextResponse } from "next/server"

export async function GET(req: NextRequest) {
    const searchParams = req.nextUrl.searchParams

    const savedBranch = searchParams.get("branch")

    try {
        const { data, error } = await supabase
            .from("billing")
            .select(`*,
                appointment:appointment!billing_appointment_id_appointment_id_fk!inner (*)`)
            .eq("status", "paid")
            .eq("appointment.branch", savedBranch)

        if (error) {
            console.log(error)

            return NextResponse.json({
                success: false
            }, { status: 400 })
        }

        let revenue = 0

        data?.forEach(data =>
            revenue += Number(data.bill)
        )

        return NextResponse.json({
            success: true,
            revenue
        }, { status: 200 })

    } catch (error) {
        console.log(error)

        return NextResponse.json({
            success: false
        }, { status: 400 })
    }
}