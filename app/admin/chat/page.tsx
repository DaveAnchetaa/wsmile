import { auth } from "@/app/lib/auth"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import ChatPage from "@/app/dentist/chat/page"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

export default async function AdminChatPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session || session.user.role !== "admin") redirect("/")

  return (
    <SidebarProvider className="h-svh">
      <AppSidebar />
      <SidebarInset className="flex min-h-0 flex-col bg-[#f5f6f7]">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-gray-200 bg-white px-2">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>
        <main className="min-h-0 flex-1">
          <ChatPage mode="admin" adminId={session.user.id} adminName={session.user.name} />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
