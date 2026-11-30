import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const themeBootstrap = `(function(){try{var theme=localStorage.getItem("theme")||"dark";if(theme==="system"){theme=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}var root=document.documentElement;root.classList.remove("light","dark");root.classList.add(theme);root.style.colorScheme=theme}catch(_){}})();`;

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
        <Script id="theme-bootstrap" strategy="beforeInteractive">{themeBootstrap}</Script>
        <ThemeProvider defaultTheme="dark" enableSystem>
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
