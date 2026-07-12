"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function Navbar() {
  const [health, setHealth] = useState<boolean | null>(null);

  useEffect(() => {
    api
      .checkHealth()
      .then(() => setHealth(true))
      .catch(() => setHealth(false));
  }, []);

  return (
    <div className="fixed top-4 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none">
      <nav className="w-full max-w-7xl pointer-events-auto bg-[#0A0A0A]/30 backdrop-blur-2xl border border-[#2A2A2A]/40 border-t-[#D4A017]/20 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
        <div className="px-6 md:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <Link href="/" className="flex items-center gap-3 group cursor-pointer">
                {/* SVG Film Icon
              <svg className="w-6 h-6 text-[#D4A017] transition-colors duration-200 group-hover:text-[#E8B828]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" />
                <line x1="7" y1="2" x2="7" y2="22" />
                <line x1="17" y1="2" x2="17" y2="22" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <line x1="2" y1="7" x2="7" y2="7" />
                <line x1="2" y1="17" x2="7" y2="17" />
                <line x1="17" y1="7" x2="22" y2="7" />
                <line x1="17" y1="17" x2="22" y2="17" />
              </svg> */}
                <span className="font-script text-3xl text-gold-gradient tracking-wide group-hover:opacity-80 transition-opacity duration-300 pr-4">
                  Irfan
                </span>
              </Link>
            </div>
            <div className="flex items-center space-x-6">
              <Link
                href="/#discover"
                className="relative text-[#A0A0A0] hover:text-[#D4A017] font-[family-name:var(--font-cormorant)] text-md font-medium tracking-widest transition-colors duration-300 cursor-pointer after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[1px] after:bg-[#D4A017] after:transition-all after:duration-300 hover:after:w-full"
              >
                Discover
              </Link>

              <div className="flex items-center gap-2" title={health ? "API is connected" : "API disconnected"}>
                <div className={`w-2 h-2 rounded-full transition-all duration-300 ${health === true ? "bg-[#04ff29] animate-glow-pulse" : health === false ? "bg-red-500" : "bg-[#A0A0A0]"}`}></div>
                <span className="text-xs text-[#A0A0A0] hidden sm:block font-jetbrains tracking-wider">
                  {health === true ? "Online" : health === false ? "Offline" : "Checking..."}
                </span>
              </div>
            </div>
          </div>
        </div>
      </nav>
    </div>
  );
}
