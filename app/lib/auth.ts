import { db } from "@/index";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import * as schema from "../../db/schema"
import { Resend } from "resend"
import { render } from "@react-email/render"
import { PasswordResetEmail } from "@/components/resend/password-reset"
import { createHash, randomUUID } from "crypto"
import { desc, eq, gt, lt } from "drizzle-orm"

const resend = new Resend(process.env.RESEND_API_KEY)

export const auth = betterAuth({
    baseURL: process.env.BETTER_AUTH_URL,
    database: drizzleAdapter(db, {
        provider: "pg",
        schema: schema
    }),
    plugins: [nextCookies()],
    emailAndPassword: {
        enabled: true,
        resetPasswordTokenExpiresIn: 60 * 60,
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: async ({ user, url, token }) => {
            await db.delete(schema.passwordResetRequest)
                .where(lt(schema.passwordResetRequest.expiresAt, new Date()))
            const [recentRequest] = await db.select({ createdAt: schema.passwordResetRequest.createdAt })
                .from(schema.passwordResetRequest)
                .where(eq(schema.passwordResetRequest.userId, user.id))
                .orderBy(desc(schema.passwordResetRequest.createdAt))
                .limit(1)
            if (recentRequest && recentRequest.createdAt.getTime() > Date.now() - 60_000) return

            const tokenHash = createHash("sha256").update(token).digest("hex")
            const expiresAt = new Date(Date.now() + 60 * 60 * 1000)

            await db.insert(schema.passwordResetRequest).values({
                id: randomUUID(),
                userId: user.id,
                tokenHash,
                expiresAt,
            })

            const html = await render(PasswordResetEmail({ firstName: user.name || "there", resetUrl: url }))
            const { error } = await resend.emails.send({
                from: "White Smile <noreply@whitesmile2000.com>",
                to: user.email,
                subject: "Reset your White Smile password",
                html,
            })
            if (error) throw error
        },
    },
    socialProviders: {
        google: {
            prompt: "select_account",
            disableImplicitSignUp: true,
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
        },
    },
    user: {
        additionalFields: {
            birthdate: {
                type: "string",
                required: false,
                fieldName: "birthdate"
            },
            otp: {
                type: "string",
                required: false,
                fieldName: "otp"
            },
            privacyNoticeVersion: {
                type: "string",
                required: false
            },
            privacyNoticeAcceptedAt: {
                type: "date",
                required: false
            },
            termsVersion: {
                type: "string",
                required: false
            },
            termsAcceptedAt: {
                type: "date",
                required: false
            },
            role: {
                input: false,
                type: "string",
                required: false,
                fieldName: "role"
            }
        }
    }
});
