"use client";

import { useAuth } from "@/lib/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { getAvatarUrl } from "@/lib/avatars";

const NAV_ITEMS = [
  { name: "Overview", href: "/profile" },
  { name: "Bot Connector", href: "/profile/bot-connector" },
  { name: "Discover", href: "/profile/discover" },
  { name: "Taste Builder", href: "/profile/preferences" },
  { name: "Database", href: "/profile/database" },
  { name: "Settings", href: "/profile/settings" },
];

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/auth?tab=login");
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[var(--profile-accent)] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const accentColor = user.accent_color || "#D4A017";
  const avatarUrl = getAvatarUrl(user.avatar_style || "ComedySpark", accentColor);

  return (
    <div 
      className="min-h-[calc(100vh-5rem)] max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row gap-8"
      style={{ "--profile-accent": accentColor } as React.CSSProperties}
    >
      {/* Sidebar (Desktop) / Top Tabs (Mobile) */}
      <aside className="w-full md:w-64 flex-shrink-0 flex flex-col gap-6">
        {/* User Card */}
        <div className="glass-card rounded-2xl p-6 flex flex-col items-center text-center border-[var(--profile-accent)]/20">
          <div className="relative w-24 h-24 rounded-full overflow-hidden ring-2 ring-[var(--profile-accent)] mb-4 bg-[#0A0A0A]">
            <Image 
              src={avatarUrl} 
              alt={`${user.username}'s avatar`}
              fill
              className="object-cover"
              unoptimized
              priority
            />
          </div>
          <h2 className="text-xl font-[family-name:var(--font-cormorant)] text-[var(--profile-accent)] font-semibold mb-1">
            {user.username}
          </h2>
          <p className="text-[#A0A0A0] text-sm truncate w-full">{user.email}</p>
        </div>

        {/* Navigation */}
        <nav className="glass-card rounded-2xl overflow-hidden flex md:flex-col overflow-x-auto md:overflow-x-visible border-[var(--profile-accent)]/20">
          <div className="flex md:flex-col min-w-max md:min-w-0 w-full p-2 gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`px-4 py-3 text-sm font-medium rounded-lg transition-all flex items-center whitespace-nowrap ${
                    isActive
                      ? "text-[var(--profile-accent)] bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] border-l-2 border-[var(--profile-accent)] md:border-l-2 md:border-b-0 border-b-2 border-l-0 md:rounded-l-none md:rounded-r-lg rounded-t-lg rounded-b-none"
                      : "text-[#A0A0A0] hover:text-[var(--profile-accent)] hover:bg-[#2A2A2A]/40 md:border-l-2 md:border-b-0 border-b-2 border-l-0 border-transparent"
                  }`}
                >
                  {item.name}
                </Link>
              );
            })}
          </div>
          
          <div className="hidden md:block p-2 mt-auto border-t border-[#2A2A2A]/40">
            <button
              onClick={() => logout()}
              className="w-full px-4 py-3 text-sm font-medium text-red-400 hover:text-red-300 hover:bg-[#2A2A2A]/40 rounded-lg transition-colors text-left"
            >
              Logout
            </button>
          </div>
        </nav>
      </aside>

      {/* Content Area */}
      <main className="flex-1 min-w-0">
        <div className="glass-card rounded-2xl min-h-[500px] p-6 md:p-8 animate-fade-in-up">
          {children}
        </div>
      </main>
    </div>
  );
}
