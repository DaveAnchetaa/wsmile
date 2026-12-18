import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { DesktopWindowControls } from "@/components/desktop-window-controls";
import { DesktopConnectivityBanner } from "@/components/desktop-connectivity-banner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  applicationName: "WhiteSmile Dental Clinic",
  title: {
    default: "WhiteSmile Dental Clinic | Confident Smiles, Caring Dentistry",
    template: "%s | WhiteSmile Dental Clinic",
  },
  description:
    "Personalized dental care made simpler. Connect with WhiteSmile Dental Clinic to manage appointments, consult with your care team, and stay on top of your oral health.",
  keywords: [
    "WhiteSmile Dental Clinic",
    "dental care",
    "oral health",
    "dentist appointments",
    "virtual dental consultation",
  ],
  verification: {
    google: "google40871603dc33eb2c.html",
  },
  openGraph: {
    type: "website",
    siteName: "WhiteSmile Dental Clinic",
    title: "WhiteSmile Dental Clinic | Confident Smiles, Caring Dentistry",
    description:
      "Personalized dental care made simpler. Manage appointments, connect with your care team, and stay on top of your oral health.",
  },
  twitter: {
    card: "summary",
    title: "WhiteSmile Dental Clinic | Confident Smiles, Caring Dentistry",
    description:
      "Personalized dental care made simpler. Connect with your care team and keep your oral health on track.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <Script src="/theme-bootstrap.js" strategy="beforeInteractive" />
        <ThemeProvider defaultTheme="dark" enableSystem>
          <TooltipProvider>
            <DesktopWindowControls />
            <DesktopConnectivityBanner />
            {children}
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
