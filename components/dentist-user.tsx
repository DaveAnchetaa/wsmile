"use client"

import { UseAuthStore } from "@/app/state/use-auth-store"
import {
    Avatar,
    AvatarFallback,
    AvatarImage,
} from "@/components/ui/avatar"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useInitials } from "@/hooks/use-initials"
import { BadgeCheckIcon, ChevronDownIcon, ImagePlus, Loader2, LogOutIcon, Pencil } from "lucide-react"
import { format } from "date-fns"
import { useEffect, useState } from "react"

export function NavUser() {
    const { auth, handleGetSession, isUpdatingProfile, handleUpdateProfile } = UseAuthStore()
    const { handleSignOut } = UseAuthStore()
    const getInitials = useInitials()
    const [profileOpen, setProfileOpen] = useState(false)
    const [name, setName] = useState("")
    const [birthdate, setBirthdate] = useState("")
    const [image, setImage] = useState<File | null>(null)
    const [imagePreview, setImagePreview] = useState("")
    const [isDragging, setIsDragging] = useState(false)
    const [isEditing, setIsEditing] = useState(false)

    const selectImage = (file: File | undefined) => {
        if (!file) return
        setImage(file)
        setImagePreview(URL.createObjectURL(file))
    }

    useEffect(() => {
        if (!auth) return

        setName(auth.name ?? "")
        setBirthdate(auth.birthdate ?? "")
        setImage(null)
        setImagePreview(auth.image ?? "")
    }, [auth, isUpdatingProfile])

    useEffect(() => {
        handleGetSession()
    }, [handleGetSession, isUpdatingProfile])

    const handleUpdateProfileVAlidation = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        await handleUpdateProfile(name, birthdate, image)

        setIsEditing(false)
    }

    const isChanges =
        name !== (auth?.name ?? "") ||
        birthdate !== (auth?.birthdate ?? "") ||
        image !== null

    return (
        <div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-gray-100 transition-colors">
                        <div className="hidden sm:grid text-right text-sm leading-tight">
                            <span className="truncate font-medium">{auth?.name}</span>
                            <span className="truncate text-xs text-muted-foreground">{auth?.email}</span>
                        </div>
                        <Avatar className="h-8 w-8 rounded-lg">
                            {auth?.image
                                ? <AvatarImage src={auth?.image} alt={auth?.name} />
                                : <AvatarFallback className="rounded-lg">{getInitials(auth?.name)}</AvatarFallback>}
                        </Avatar>
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    className="w-fit"
                    side="bottom"
                    align="end"
                    sideOffset={4}
                >
                    <DropdownMenuLabel className="p-0 font-normal">
                        <div className="flex items-center gap-2 px-1 py-1.5 text-sm">
                            <Avatar className="h-8 w-8 rounded-lg">
                                {auth?.image
                                    ? <AvatarImage src={auth?.image} alt={auth?.name} />
                                    : <AvatarFallback className="rounded-lg">{getInitials(auth?.name)}</AvatarFallback>}

                            </Avatar>
                            <div className="grid flex-1 text-left text-sm leading-tight">
                                <span className="truncate font-medium">{auth?.name}</span>
                                <span className="truncate text-xs">{auth?.email}</span>
                            </div>
                        </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                        <DropdownMenuItem onClick={() => setProfileOpen(true)}>
                            <BadgeCheckIcon
                            />
                            Account
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
                        <LogOutIcon
                        />
                        Log out
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
                <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-2xl">{isEditing ? "Edit profile" : "Account"}</DialogTitle>
                        <DialogDescription>{isEditing ? "Update your personal account information." : "Your personal account information."}</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleUpdateProfileVAlidation} className="grid gap-5 pt-2">
                        <div className="flex items-center gap-4 rounded-xl bg-gray-50 p-4">
                            <Avatar className="size-16 rounded-xl">
                                {imagePreview ? <AvatarImage src={imagePreview} alt={name} /> : <AvatarFallback className="rounded-xl text-lg">{getInitials(name)}</AvatarFallback>}
                            </Avatar>
                            <div>
                                <p className="font-semibold text-gray-900">{name || "Your profile"}</p>
                                <p className="text-sm text-muted-foreground">{auth?.email}</p>
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <label htmlFor="dialog-profile-name" className="text-sm font-medium">Full name</label>
                            <Input id="dialog-profile-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter your full name" disabled={!isEditing || isUpdatingProfile} readOnly={!isEditing} />
                        </div>
                        <div className="grid gap-2">
                            <label htmlFor="dialog-profile-email" className="text-sm font-medium">Email</label>
                            <Input id="dialog-profile-email" value={auth?.email ?? ""} disabled readOnly />
                        </div>
                        <div className="grid gap-2">
                            <label
                                htmlFor="dialog-profile-birthdate"
                                className="text-sm font-medium"
                            >
                                Birthdate
                            </label>

                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        id="dialog-profile-birthdate"
                                        type="button"
                                        variant="outline"
                                        data-empty={!birthdate}
                                        disabled={!isEditing || isUpdatingProfile}
                                        aria-label="Choose birthdate"
                                        className="w-full justify-between font-normal data-[empty=true]:text-muted-foreground"
                                    >
                                        {birthdate ? format(new Date(`${birthdate}T00:00:00`), "PPP") : <span>Select date</span>}
                                        <ChevronDownIcon className="size-4" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                        mode="single"
                                        selected={birthdate ? new Date(`${birthdate}T00:00:00`) : undefined}
                                        onSelect={(date) => setBirthdate(date ? format(date, "yyyy-MM-dd") : "")}
                                        defaultMonth={birthdate ? new Date(`${birthdate}T00:00:00`) : undefined}
                                        captionLayout="dropdown"
                                        disabled={{ after: new Date() }}
                                    />
                                </PopoverContent>
                            </Popover>

                            {!birthdate && (
                                <p className="text-xs text-muted-foreground">
                                    Please add your birthdate to complete your profile.
                                </p>
                            )}
                        </div>
                        {isEditing && (
                            <div className="grid gap-2">
                                <label htmlFor="dialog-profile-image" className="text-sm font-medium">Profile image</label>
                                <label
                                    htmlFor="dialog-profile-image"
                                    onDragOver={(event) => {
                                        event.preventDefault()
                                        setIsDragging(true)
                                    }}
                                    onDragLeave={() => setIsDragging(false)}
                                    onDrop={(event) => {
                                        event.preventDefault()
                                        setIsDragging(false)
                                        selectImage(event.dataTransfer.files[0])
                                    }}
                                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${isDragging ? "border-red-500 bg-red-50" : "border-gray-300 bg-gray-50 hover:border-red-400 hover:bg-red-50/50"}`}
                                >
                                    <ImagePlus className="size-8 text-red-600" />
                                    <span className="font-medium text-gray-900">Drop your image here</span>
                                    <span className="text-sm text-muted-foreground">Or click to browse</span>
                                    <Input
                                        id="dialog-profile-image"
                                        type="file"
                                        className="sr-only"
                                        onChange={(e) => selectImage(e.target.files?.[0])}
                                        accept="image/jpeg,image/png,image/webp,image/gif"
                                        disabled={isUpdatingProfile}
                                    />
                                </label>
                            </div>
                        )}
                        <div className="flex justify-end gap-2">
                            {isEditing && (
                                <Button type="button" variant="outline" onClick={() => setIsEditing(false)}>
                                    Cancel
                                </Button>
                            )}

                            <Button type="button"
                                onClick={() => {
                                    setIsEditing(!isEditing)
                                }}
                                hidden={isEditing}
                                disabled={isUpdatingProfile}>
                                {isUpdatingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="size-4" />}

                                Edit profile
                            </Button>
                            <Button
                                type="submit"
                                onClick={() => {
                                    setIsEditing(!isEditing)
                                }}
                                disabled={isUpdatingProfile || (isEditing && !isChanges)}
                                hidden={!isEditing}
                            >
                                {isUpdatingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                                Save changes
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    )
}
