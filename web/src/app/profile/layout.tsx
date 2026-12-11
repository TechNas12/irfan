"use client";

import { useAuth } from "@/lib/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { getAvatarUrl } from "@/lib/avatars";

const NAV_ITEMS = [
  { name: "Overview", href: "/profile" },
  { name: "Your picks", href: "/profile/discover" },
  { name: "Taste Builder", href: "/profile/preferences" },
  { name: "Catalogue", href: "/profile/database" },
  { name: "Bots", href: "/profile/bot-connector" },
  { name: "Settings", href: "/profile/settings" },
];

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !user) router.push("/auth?tab=login");
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="app">
        <div className="wrap grid gap-4">
          <div className="skeleton h-12 w-1/3 rounded" />
          <div className="skeleton h-64 w-full rounded" />
        </div>
      </div>
    );
  }

  const accentColor = user.accent_color || "#e0a45a";
  const avatarUrl = getAvatarUrl(user.avatar_style || "ComedySpark", accentColor);

  return (
    <div className="app profile" style={{ "--profile-accent": accentColor } as React.CSSProperties}>
      <div className="wrap profile__grid">
        <aside className="profile__rail">
          <div className="profile__me">
            <div className="relative w-14 h-14 rounded-full overflow-hidden bg-raised shrink-0">
              <Image src={avatarUrl} alt={`${user.username}'s avatar`} fill className="object-cover" unoptimized priority />
            </div>
            <div className="min-w-0">
              <p className="font-medium text-lg truncate">{user.username}</p>
              <p className="text-sm text-muted truncate">{user.email}</p>
            </div>
          </div>

          <nav className="profile__nav" aria-label="Profile">
            {[...NAV_ITEMS, ...(user.is_admin ? [{ name: "Admin console", href: "/admin" }] : [])].map((item) => (
              <Link key={item.name} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>
                {item.name}
              </Link>
            ))}
            <button type="button" onClick={() => logout()}>Sign out</button>
          </nav>
        </aside>

        <div className="profile__body min-w-0">{children}</div>
      </div>
    </div>
  );
}
