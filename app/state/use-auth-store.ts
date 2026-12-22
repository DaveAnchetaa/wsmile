import { create } from "zustand"
import { authClient } from "../lib/auth-client";
import { toast } from "sonner";
import { persistAdminBranch } from "../lib/admin-branch";
import { compressImageToUploadLimit } from "../lib/image-upload";

interface User {
    name: string;
    email: string;
    emailVerified: boolean;
    image: string;
    id: string;
    birthdate: string;
    role: string;
}

interface AuthState {
    isLoading: boolean;
    isUpdatingProfile: boolean;
    isAuthenticating: boolean;
    isAuthenticatingGoogle: boolean;
    auth: User | null;
    signInWithGoogle: (intent: "sign-in" | "sign-up") => Promise<void>;
    handleSignOut: () => Promise<void>;
    handleSignInValidation: (email: string, password: string) => Promise<void>;
    handleSignUpValidation: (name: string, email: string, password: string, birthdate: string | Date, privacyNoticeAccepted: boolean, termsAccepted: boolean) => Promise<void>;
    handleGetSession: () => Promise<void>;
    handleEmailVerification: (otp: string) => Promise<void>;
    handleUpdateProfile: (name: string, birthdate: string, image: File | null) => Promise<void>;
}


export const UseAuthStore = create<AuthState>((set) => ({
    isLoading: false,
    isUpdatingProfile: false,
    isAuthenticating: false,
    isAuthenticatingGoogle: false,
    auth: null,

    signInWithGoogle: async (intent) => {
        set({ isAuthenticatingGoogle: true })

        try {
            persistAdminBranch()
            await authClient.signIn.social({
                provider: "google",
                callbackURL: "/",
                requestSignUp: intent === "sign-up",
                errorCallbackURL: intent === "sign-in" ? "/signin?error=signup_disabled" : "/signup?error=google_signup_failed",
            });
        } catch (error) {
            console.log(error)
        } finally {
            set({ isAuthenticatingGoogle: false })
        }
    },

    handleSignOut: async () => {
        try {
            await fetch("/api/auth/signout", {
                method: "POST",
                credentials: "include"
            })

            window.location.reload()
        } catch (error) {
            console.log(error)
        }
    },

    handleSignInValidation: async (email, password) => {
        set({ isAuthenticating: true })

        try {
            const result = await fetch("/api/auth/signin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email,
                    password
                })
            })

            const res = await result.json()

            if (res.success) {
                persistAdminBranch()
                toast.success("Sign in successfully!")

                window.location.reload()
            } else {
                toast.error(res.message)
            }
        } catch (error: any) {
            console.log(error)
        } finally {
            set({ isAuthenticating: false })
        }
    },

    handleSignUpValidation: async (name, email, password, birthdate, privacyNoticeAccepted, termsAccepted) => {
        set({ isAuthenticating: true })

        try {
            const result = await fetch("/api/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, email, password, birthdate, privacyNoticeAccepted, termsAccepted })
            })

            const res = await result.json()

            if (res.success) {
                persistAdminBranch()
                toast.success("Sign up successfully!")

                window.location.reload()
            } else {
                toast.error(res.message)
            }
        } catch (error) {
            console.log(error)
        } finally {
            set({ isAuthenticating: false })
        }
    },

    handleGetSession: async () => {
        set({ isLoading: true })

        try {
            const result = await fetch("/api/auth/session")

            const res = await result.json()

            set({ auth: res.user })
        } catch (error) {
            console.log(error)
        } finally {
            set({ isLoading: false })
        }
    },

    handleEmailVerification: async (otp) => {
        set({ isLoading: true })

        try {
            const result = await fetch("/api/auth/verification", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ otp })
            })

            const res = await result.json()

            if (res.success) {
                toast.success(res.message)

                window.location.reload()
            } else {
                toast.error(res.message || res.error || "Unable to verify your code.")
                if (result.status === 401) window.location.replace("/")
            }
        } catch {
            toast.error("Unable to reach the verification service. Please try again.")
        } finally {
            set({ isLoading: false })
        }
    },

    handleUpdateProfile: async (name, birthdate, image) => {
        set({ isUpdatingProfile: true })

        try {
            let base64: string | null = null

            if (image instanceof File) {
                const compressedImage = await compressImageToUploadLimit(image)
                base64 = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader()
                    reader.onloadend = () => resolve(reader.result as string)
                    reader.onerror = reject
                    reader.readAsDataURL(compressedImage)
                })
            }

            const body: { name: string; birthdate: string; image?: string } = { name, birthdate }
            if (base64) body.image = base64

            await fetch("/api/auth/profile", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body)
            })
        } catch (error) {
            console.log(error)
        } finally {
            set({ isUpdatingProfile: false })
        }
    }
}))
