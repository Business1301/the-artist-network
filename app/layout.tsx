import type { Metadata } from "next";
import { Geist } from "next/font/google";
import AuthUrlSanitizer from "@/app/components/AuthUrlSanitizer";
import { NavigationFeedback } from "@/app/components/NavigationFeedback";
import { AuthSessionProvider } from "@/lib/auth/sessionContext";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "The Artist Network — Find & Book Creative Talent",
  description:
    "The Artist Network connects artists with businesses, event organizers, venues, and customers. Browse singers, DJs, dancers, painters, and more.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-white text-gray-900">
        <AuthSessionProvider>
          <NavigationFeedback />
          <AuthUrlSanitizer />
          {children}
        </AuthSessionProvider>
      </body>
    </html>
  );
}
