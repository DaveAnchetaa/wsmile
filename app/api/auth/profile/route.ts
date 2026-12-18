import { auth } from "@/app/lib/auth";
import { supabaseAdmin } from "@/utils/supabase/server";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { writeAuditLog } from "@/app/api/admin/audit/write";
import { MAX_IMAGE_UPLOAD_BYTES } from "@/app/lib/image-upload";

export async function POST(req: NextRequest) {
    const session = await auth.api.getSession({
        headers: await headers()
    })

    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null) as { name?: unknown; birthdate?: unknown; image?: unknown } | null
    const name = typeof body?.name === "string" ? body.name.trim() : ""
    const birthdate = body?.birthdate === "" || body?.birthdate === null ? null : body?.birthdate
    if (!body || name.length < 2 || name.length > 160) {
        return NextResponse.json({ error: "Name must be between 2 and 160 characters" }, { status: 400 });
    }
    if (birthdate !== null && (
        typeof birthdate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(birthdate) ||
        Number.isNaN(new Date(`${birthdate}T00:00:00Z`).getTime()) ||
        new Date(`${birthdate}T00:00:00Z`).toISOString().slice(0, 10) !== birthdate
    )) {
        return NextResponse.json({ error: "Enter a valid birthdate" }, { status: 400 });
    }
    if (typeof body.image !== "undefined" && body.image !== null && typeof body.image !== "string") {
        return NextResponse.json({ error: "Choose a valid profile image" }, { status: 400 });
    }

    try {
        const profileUpdates: {
            name: string
            birthdate: string | null
            image?: string
        } = { name, birthdate }

        if (typeof body.image === "string") {
            const match = body.image.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/)

            if (!match) {
                return NextResponse.json({ error: "Unsupported image format" }, { status: 400 });
            }

            const [, contentType, encodedImage] = match
            const imageBuffer = Buffer.from(encodedImage, "base64")

            if (imageBuffer.length > MAX_IMAGE_UPLOAD_BYTES) {
                return NextResponse.json({ error: "Profile images must be 100 KB or smaller" }, { status: 400 });
            }

            const { error: uploadError } = await supabaseAdmin.storage
                .from(process.env.SUPABASE_STORAGE_BUCKET ?? "avatars")
                .upload(`${session.user.id}/avatar`, imageBuffer, {
                    contentType,
                    upsert: true,
                    cacheControl: "3600",
                });

            if (uploadError) {
                console.error("Unable to upload profile image", uploadError)
                return NextResponse.json({ error: "Unable to upload profile image" }, { status: 500 });
            }

            const publicUrl = supabaseAdmin.storage
                .from(process.env.SUPABASE_STORAGE_BUCKET ?? "avatars")
                .getPublicUrl(`${session.user.id}/avatar`).data.publicUrl
            profileUpdates.image = `${publicUrl}?v=${Date.now()}`
        }

        const { data, error } = await supabaseAdmin.from("user")
            .update(profileUpdates)
            .eq("id", session.user.id)
            .select("name, birthdate, image")
            .single();

        if (error) {
            console.error("Unable to update user profile", error)
            return NextResponse.json({ error: "Unable to update your profile" }, { status: 500 });
        }

        await writeAuditLog({ actorId: session.user.id, action: "POST", resource: "user profile", recordId: session.user.id, recordName: data.name, details: { fields: ["name", "birthdate", ...(typeof body.image === "string" ? ["image"] : [])] } })

        return NextResponse.json({ success: true, profile: data }, { status: 200 });
    } catch (error) {
        console.error("Unable to update user profile", error)
        return NextResponse.json({ error: "Unable to update your profile" }, { status: 500 });
    }
}
