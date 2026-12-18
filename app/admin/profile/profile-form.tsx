"use client"

import { useEffect, useRef, useState } from "react"
import type { FormEvent } from "react"
import { Camera, Loader2 } from "lucide-react"

import { UseAuthStore } from "@/app/state/use-auth-store"
import { compressImageToUploadLimit } from "@/app/lib/image-upload"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"

type Profile = {
  name: string
  email: string
  birthdate: string
  image: string | null
}

type ProfileUpdateResponse = {
  error?: string
  profile?: {
    name: string
    birthdate: string | null
    image: string | null
  }
}

export function AdminProfileForm({
  initialProfile,
}: {
  initialProfile: Profile
}) {
  const [savedProfile, setSavedProfile] = useState(initialProfile)
  const [name, setName] = useState(initialProfile.name)
  const [birthdate, setBirthdate] = useState(initialProfile.birthdate)
  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState(initialProfile.image ?? "")
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const previewUrl = useRef<string | null>(null)
  const handleGetSession = UseAuthStore((state) => state.handleGetSession)

  useEffect(() => {
    return () => {
      if (previewUrl.current) {
        URL.revokeObjectURL(previewUrl.current)
      }
    }
  }, [])

  const isDirty =
    name !== savedProfile.name ||
    birthdate !== savedProfile.birthdate ||
    image !== null

  function selectImage(file: File | null) {
    if (previewUrl.current) {
      URL.revokeObjectURL(previewUrl.current)
      previewUrl.current = null
    }

    setImage(file)
    setError("")
    setSuccess("")

    if (file) {
      previewUrl.current = URL.createObjectURL(file)
      setImagePreview(previewUrl.current)
    } else {
      setImagePreview(savedProfile.image ?? "")
    }
  }

  function cancelChanges() {
    setName(savedProfile.name)
    setBirthdate(savedProfile.birthdate)
    setImage(null)
    setImagePreview(savedProfile.image ?? "")
    setError("")
    setSuccess("")

    if (previewUrl.current) {
      URL.revokeObjectURL(previewUrl.current)
      previewUrl.current = null
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) return

    const trimmedName = name.trim()
    if (trimmedName.length < 2 || trimmedName.length > 160) {
      setError("Name must be between 2 and 160 characters.")
      return
    }

    if (
      image &&
      (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        image.type
      ) ||
        image.size > 5 * 1024 * 1024)
    ) {
      setError("Choose a JPEG, PNG, WebP, or GIF image no larger than 5 MB.")
      return
    }

    setIsSaving(true)
    setError("")
    setSuccess("")

    try {
      const body: { name: string; birthdate: string | null; image?: string } = {
        name: trimmedName,
        birthdate: birthdate || null,
      }

      if (image) {
        const compressedImage = await compressImageToUploadLimit(image)
        body.image = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () =>
            typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error("Unable to read the selected image."))
          reader.onerror = () =>
            reject(reader.error ?? new Error("Unable to read the selected image."))
          reader.readAsDataURL(compressedImage)
        })
      }

      const response = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const result = (await response.json()) as ProfileUpdateResponse

      if (!response.ok || !result.profile) {
        throw new Error(result.error ?? "Unable to update your profile.")
      }

      const updatedProfile: Profile = {
        ...savedProfile,
        name: result.profile.name,
        birthdate: result.profile.birthdate ?? "",
        image: result.profile.image,
      }

      setSavedProfile(updatedProfile)
      setName(updatedProfile.name)
      setBirthdate(updatedProfile.birthdate)
      setImage(null)
      setImagePreview(updatedProfile.image ?? "")

      if (previewUrl.current) {
        URL.revokeObjectURL(previewUrl.current)
        previewUrl.current = null
      }

      await handleGetSession()
      setSuccess("Your profile has been updated.")
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to update your profile."
      )
    } finally {
      setIsSaving(false)
    }
  }

  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U"

  return (
    <SidebarProvider className="overflow-x-clip">
      <AppSidebar />
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <main className="mx-auto min-w-0 w-full max-w-5xl space-y-6 px-5 py-8 sm:px-8">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Account settings
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
              My profile
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Update your personal account information.
            </p>
          </div>

          <form className="space-y-5" onSubmit={saveProfile}>
            <Card className="gap-5 rounded-xl border-border bg-card p-6 shadow-sm">
              <div>
                <h2 className="font-semibold text-foreground">Profile photo</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choose a JPEG, PNG, WebP, or GIF image up to 5 MB.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-5">
                <Avatar className="size-20 rounded-xl">
                  {imagePreview ? (
                    <AvatarImage src={imagePreview} alt={name} />
                  ) : null}
                  <AvatarFallback className="rounded-xl text-lg">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <label
                  htmlFor="profile-image"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
                >
                  <Camera className="size-4" />
                  Change photo
                </label>
                <Input
                  id="profile-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(event) =>
                    selectImage(event.currentTarget.files?.[0] ?? null)
                  }
                  disabled={isSaving}
                />
              </div>
            </Card>

            <Card className="gap-5 rounded-xl border-border bg-card p-6 shadow-sm">
              <div>
                <h2 className="font-semibold text-foreground">
                  Personal information
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your email address is managed by your sign-in method.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium">
                  Full name
                  <Input
                    value={name}
                    placeholder="Enter your full name"
                    onChange={(event) => {
                      setName(event.target.value)
                      setError("")
                      setSuccess("")
                    }}
                    maxLength={160}
                    required
                    disabled={isSaving}
                    autoComplete="name"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Email
                  <Input value={initialProfile.email} readOnly disabled />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Birthdate
                  <Input
                    type="date"
                    value={birthdate}
                    onChange={(event) => {
                      setBirthdate(event.target.value)
                      setError("")
                      setSuccess("")
                    }}
                    max={new Date().toISOString().slice(0, 10)}
                    disabled={isSaving}
                  />
                </label>
              </div>
            </Card>

            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
            {success ? (
              <p className="text-sm text-muted-foreground" role="status">
                {success}
              </p>
            ) : null}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={cancelChanges}
                disabled={!isDirty || isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!isDirty || isSaving}>
                {isSaving ? <Loader2 className="size-4 animate-spin" /> : null}
                Save changes
              </Button>
            </div>
          </form>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
