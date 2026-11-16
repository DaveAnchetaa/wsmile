import { supabase } from "@/utils/supabase/client";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    const today = new Date();
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const searchParams = req.nextUrl.searchParams
    const savedBranch = searchParams.get("branch")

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
    const startOfYesterday = new Date(
        yesterday.getFullYear(),
        yesterday.getMonth(),
        yesterday.getDate()
    );
    const endOfYesterday = new Date(
        yesterday.getFullYear(),
        yesterday.getMonth(),
        yesterday.getDate() + 1
    );

    try {
        const { data: today, error: todayError } = await supabase
            .from("billing")
            .select(`*,
        appointment:appointment!billing_appointment_id_appointment_id_fk!inner (*)`)
            .eq("appointment.branch", savedBranch)
            .lt("paid_at", endOfDay.toISOString())
            .gte("paid_at", startOfDay.toISOString())
            .eq("status", "paid")

        const { data: yesterday, error: yesterdayError } = await supabase
            .from("billing")
            .select(`*,
        appointment:appointment!billing_appointment_id_appointment_id_fk!inner (*)`)
            .eq("appointment.branch", savedBranch)
            .lt("paid_at", endOfYesterday.toISOString())
            .gte("paid_at", startOfYesterday.toISOString())
            .eq("status", "paid")

        if (todayError || yesterdayError) {
            console.log(todayError, yesterdayError)
            return NextResponse.json({
                success: false
            }, { status: 400 })
        }

        let todayRevenue = 0

        today?.forEach(data =>
            todayRevenue += Number(data.bill)
        )

        let yesterdayRevenue = 0

        yesterday?.forEach(data =>
            yesterdayRevenue += Number(data.bill)
        )

        let revenuePercentage: number = 0

        if (yesterdayRevenue > 0) {
            revenuePercentage = ((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100
        } else if (todayRevenue > 0) {
            revenuePercentage = 100
        }

        return NextResponse.json({
            success: true,
            revenue: todayRevenue,
            revenuePercentage,
            yesterdayRevenue
        }, { status: 200 })

    } catch (error) {
        console.log(error)

        return NextResponse.json({
            success: false
        }, { status: 400 })
    }
}