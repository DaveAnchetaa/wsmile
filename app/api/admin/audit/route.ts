import { supabase } from "@/utils/supabase/client"
import { NextRequest, NextResponse } from "next/server"

export async function GET(req: NextRequest) {
    const searchParams = req.nextUrl.searchParams

    const page = Number(searchParams.get("page")) || 1
    const limit = Number(searchParams.get("limit")) || 10
    const search = searchParams.get("search")?.trim().toLowerCase() || ""
    const role = searchParams.get("role") || "all"
    const status = searchParams.get("status") || "all"
    const dateRange = searchParams.get("dateRange") || "all"

    try {
        const { data, error } = await supabase
            .from("audit")
            .select(`*,
            user:user!audit_patient_id_user_id_fk (*),
            admin:user!audit_performed_by_user_id_fk (*)`)
            .order("created_at", { ascending: false })

        if (error) {
            console.log(error)
            return NextResponse.json(
                { success: false },
                { status: 400 }
            );
        }

        const now = new Date()
        const dateStart = dateRange === "today"
            ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
            : dateRange === "7d"
                ? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
                : dateRange === "30d"
                    ? new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
                    : null

        const filteredData = (data ?? []).filter((log) => {
            const searchableText = [
                log.id,
                log.action,
                log.admin?.name,
                log.user?.name,
            ].join(" ").toLowerCase()
            const matchesSearch = !search || searchableText.includes(search)
            const matchesRole = role === "all" || log.admin?.role === role
            const matchesStatus = status === "all" || log.status === status
            const matchesDate = !dateStart || new Date(log.created_at) >= dateStart

            return matchesSearch && matchesRole && matchesStatus && matchesDate
        })

        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000)
        const todayLogs = (data ?? []).filter((log) => new Date(log.created_at) >= startOfToday)
        const criticalEvents = (data ?? []).filter((log) =>
            log.status === "critical" && new Date(log.created_at) >= last24Hours
        ).length
        const activeUserCounts = new Map<string, { name: string; image?: string; actions: number }>()

        for (const log of todayLogs) {
            const admin = Array.isArray(log.admin) ? log.admin[0] : log.admin
            if (!admin?.id) continue

            const existing = activeUserCounts.get(admin.id)
            activeUserCounts.set(admin.id, {
                name: admin.name,
                image: admin.image,
                actions: (existing?.actions ?? 0) + 1,
            })
        }

        const mostActiveUser = [...activeUserCounts.values()].sort((a, b) => b.actions - a.actions)[0] ?? null

        const from = (page - 1) * limit
        const pagedData = filteredData.slice(from, from + limit)

        return NextResponse.json({
            success: true,
            data: pagedData,
            pagination: {
                page,
                limit,
                total: filteredData.length,
                totalPages: Math.ceil(filteredData.length / limit),
            },
            summary: {
                todayActivity: todayLogs.length,
                criticalEvents,
                mostActiveUser,
            },
        }, { status: 200 })
    } catch (error) {
        console.log(error)

        return NextResponse.json({
            success: false,
        }, { status: 400 })
    }
}