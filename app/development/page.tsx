"use client";

import { Construction, Sparkles } from "lucide-react";

export default function UnderDevelopmentPage() {
    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-6">
            <div className="absolute inset-0 overflow-hidden">
                <div className="absolute left-[10%] top-[20%] h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
                <div className="absolute bottom-[10%] right-[10%] h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
            </div>

            <section className="relative z-10 mx-auto max-w-xl text-center">
                <div className="mx-auto mb-8 flex size-20 items-center justify-center rounded-3xl border bg-card shadow-sm">
                    <Construction className="size-10 text-primary" />
                </div>

                <div className="mb-5 inline-flex items-center gap-2 rounded-full border bg-muted px-4 py-1.5 text-sm font-medium">
                    Currently building
                </div>

                <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
                    Under Development
                </h1>

                <p className="mt-6 text-base leading-relaxed text-muted-foreground sm:text-lg">
                    We're working hard to bring this system to life. Please check back
                    soon for updates.
                </p>

                <div className="mt-10">
                    <div className="mb-3 flex justify-between text-sm">
                        <span className="text-muted-foreground">Development progress</span>
                        <span className="font-medium">In progress</span>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full w-2/3 animate-pulse rounded-full bg-primary" />
                    </div>
                </div>
            </section>

            <p className="absolute bottom-8 text-sm text-muted-foreground">
                Something great is on the way
            </p>
        </main>
    );
}