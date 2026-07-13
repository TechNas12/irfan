import type { Metadata } from "next";
import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Irfan — Movie Recommender",
  description: "Premium AI-powered hybrid movie recommender blending collaborative filtering and semantic plot analysis.",
};

import { AuthProvider } from "@/lib/AuthContext";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans bg-[#0A0A0A] text-[#FAFAFA] min-h-screen flex flex-col antialiased">
        <AuthProvider>
          <Navbar />
          <main className="flex-grow pt-20">{children}</main>
        </AuthProvider>

        <footer className="border-t border-[#2A2A2A]/50 bg-[#0A0A0A] py-10 mt-16 text-center">
          <p className="text-[#A0A0A0] text-sm tracking-wide">
            © {new Date().getFullYear()}{" "}
            <span className="text-[#D4A017] align-middle">
              Irfan
            </span>{" "}
            Recommender. Powered by TMDB & MovieLens.
          </p>
        </footer>
      </body>
    </html>
  );
}
