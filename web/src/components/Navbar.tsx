"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";

export default function Navbar() {
  const [health, setHealth] = useState<boolean | null>(null);
  const { user, logout } = useAuth();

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

              {/* User Dropdown */}
              <div className="relative group">
                <div className="cursor-pointer text-[#A0A0A0] hover:text-[#D4A017] transition-colors duration-300 p-2">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                </div>
                
                <div className="absolute right-0 mt-2 w-48 bg-[#111111] border border-[#2A2A2A]/40 rounded-xl shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 z-50 overflow-hidden">
                  {user ? (
                    <>
                      <div className="px-4 py-3 border-b border-[#2A2A2A]/40 text-sm">
                        <p className="text-[#FAFAFA] font-medium">{user.username}</p>
                        <p className="text-[#A0A0A0] text-xs truncate">{user.email}</p>
                      </div>
                      <Link href="/profile" className="block px-4 py-2 text-sm text-[#A0A0A0] hover:text-[#D4A017] hover:bg-[#2A2A2A]/20 transition-colors">
                        Profile
                      </Link>
                      <button onClick={logout} className="w-full text-left px-4 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-[#2A2A2A]/20 transition-colors">
                        Logout
                      </button>
                    </>
                  ) : (
                    <>
                      <Link href="/auth?tab=login" className="block px-4 py-2 text-sm text-[#A0A0A0] hover:text-[#D4A017] hover:bg-[#2A2A2A]/20 transition-colors">
                        Login
                      </Link>
                      <Link href="/auth?tab=register" className="block px-4 py-2 text-sm text-[#A0A0A0] hover:text-[#D4A017] hover:bg-[#2A2A2A]/20 transition-colors">
                        Register
                      </Link>
                    </>
                  )}
                </div>
              </div>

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
