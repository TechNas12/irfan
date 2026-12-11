"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";

const GRAPH_VIEWS = [
  { view: "schema", name: "Schema" },
  { view: "actor", name: "Actors" },
  { view: "director", name: "Directors" },
  { view: "crew", name: "Crew" },
  { view: "company", name: "Production / Studios" },
  { view: "studio_director", name: "Studios ↔ Directors" },
  { view: "genre", name: "Genres" },
  { view: "language", name: "Languages" },
  { view: "country", name: "Countries" },
  { view: "keyword", name: "Keywords" },
  { view: "collection", name: "Collections" },
];

const SECTIONS = [
  { name: "Overview", href: "/admin" },
  { name: "Data Graph", href: "/admin/graph", children: GRAPH_VIEWS },
  { name: "Embeddings", href: "/admin/embeddings" },
  { name: "Data Browser", href: "/admin/data" },
  { name: "Ingestion", href: "/admin/ingestion" },
  { name: "Model Training", href: "/admin/models" },
  { name: "Production", href: "/admin/production" },
  { name: "Access", href: "/admin/access" },
];

function AdminNav() {
  const pathname = usePathname();
  const params = useSearchParams();
  const currentView = params.get("view") || "actor";

  return (
    <nav className="profile__nav admin__nav" aria-label="Admin">
      {SECTIONS.map((s) => {
        const here = s.href === "/admin" ? pathname === "/admin" : pathname.startsWith(s.href);
        return (
          <div key={s.href} className="grid">
            <Link href={s.children ? `${s.href}?view=actor` : s.href} aria-current={here && !s.children ? "page" : undefined}
              className={here && s.children ? "!text-ink" : ""}>
              {s.name}
            </Link>
            {s.children && here && (
              <div className="admin__subnav">
                {s.children.map((c) => (
                  <Link key={c.view} href={`${s.href}?view=${c.view}`} aria-current={currentView === c.view ? "page" : undefined}>
                    {c.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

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

  if (!user.is_admin) {
    return (
      <div className="app">
        <div className="wrap grid gap-4 max-w-xl">
          <p className="eyebrow">Admin</p>
          <h1 className="text-4xl">Not authorised</h1>
          <p className="text-muted">
            This area is for administrators. Ask an existing admin to grant your account access from Admin → Access.
          </p>
          <div><Link className="btn btn--secondary" href="/">Back to Irfan</Link></div>
        </div>
      </div>
    );
  }

  return (
    <div className="app admin">
      <div className="wrap admin__grid">
        <aside className="admin__rail">
          <div className="grid gap-1">
            <p className="eyebrow">Irfan</p>
            <p className="text-xl font-medium">Admin console</p>
            <p className="text-sm text-muted truncate">{user.email}</p>
          </div>
          <Suspense fallback={null}>
            <AdminNav />
          </Suspense>
          <Link href="/profile" className="text-sm text-muted hover:text-ink">← Back to profile</Link>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
