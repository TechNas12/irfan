"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LandingClose from "./LandingClose";

/* The app screens' footer. The landing page gets its closing screen (footer.closing) instead. */
export default function AppFooter() {
  const pathname = usePathname();
  if (pathname === "/") return <LandingClose />;
  return (
    <footer className="app-foot">
      <div className="wrap app-foot__row">
        {/* a full load, so the landing page mounts its effect, diagram and moment */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="nav__logo" href="/">
          <span className="mark" data-mark="arc" aria-hidden="true"></span>Irfan
        </a>
        <nav className="app-foot__links" aria-label="Footer">
          <Link href="/browse">Browse</Link>
          <Link href="/browse#discover">Discover</Link>
          <Link href="/profile">Profile</Link>
        </nav>
        <p className="app-foot__legal">
          &copy; {new Date().getFullYear()} Irfan · Film data and posters from TMDB · Ratings from MovieLens
        </p>
      </div>
    </footer>
  );
}
