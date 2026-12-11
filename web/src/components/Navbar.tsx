"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { HOMEPAGE_ROWS } from "@/lib/homepageConfig";
import { MovieCard as MovieCardType } from "@/lib/types";

/* nav-mega: one fixed, opaque bar on the page's .wrap; "Browse" opens a full-width panel of shelves
   and one picture card. The kit's system.js adds the phone sheet, Escape and aria-expanded. */
export default function Navbar() {
  const { user, logout } = useAuth();
  const [health, setHealth] = useState<boolean | null>(null);
  const [feature, setFeature] = useState<MovieCardType | null>(null);

  useEffect(() => {
    api.checkHealth().then(() => setHealth(true)).catch(() => setHealth(false));
    api
      .recommend({ filters: { genres: ["Drama"], year_from: 1990 }, n: 1 })
      .then((r) => setFeature(r.results[0] ?? null))
      .catch(() => setFeature(null));
  }, []);

  const mainHref = user ? "/profile/preferences" : "/auth?tab=register";

  return (
    <header className="nav">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">Skip to content</a>
        {/* a full load, so the landing page mounts its effect, diagram and moment */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="nav__logo" href="/">
          <span className="mark" data-mark="arc" aria-hidden="true"></span>Irfan
        </a>
        <nav className="nav__links" aria-label="Main">
          <div className="nav__item">
            <Link className="nav__link" href="/browse">
              Browse{" "}
              <svg className="chev" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <div className="nav__menu">
              <div className="wrap grid">
                <div className="menu-col span-3">
                  <p className="t-label">Shelves</p>
                  {HOMEPAGE_ROWS.slice(0, 3).map((row) => (
                    <Link key={row.id} href={`/browse#${row.id}`}>
                      {row.title}
                      <span>{shelfLine(row.id)}</span>
                    </Link>
                  ))}
                </div>
                <div className="menu-col span-3">
                  <p className="t-label">More shelves</p>
                  {HOMEPAGE_ROWS.slice(3).map((row) => (
                    <Link key={row.id} href={`/browse#${row.id}`}>
                      {row.title}
                      <span>{shelfLine(row.id)}</span>
                    </Link>
                  ))}
                </div>
                <div className="menu-col span-3">
                  <p className="t-label">Find a film</p>
                  <Link href="/browse#discover">
                    Filters<span>By genre, year and language</span>
                  </Link>
                  <Link href={user ? "/profile/discover" : "/auth?tab=login"}>
                    Your picks<span>A hundred films ranked for you</span>
                  </Link>
                </div>
                {feature && (
                  <Link className="menu-card span-3 start-10" href={`/movie/${feature.movie_id}`}>
                    <div className="panel">
                      {feature.poster_path && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="frame__img" src={`https://image.tmdb.org/t/p/w342${feature.poster_path}`} alt={`Poster of ${feature.title}`} />
                      )}
                    </div>
                    <span className="t-card">{feature.title}</span>
                    <span className="t-small muted">
                      {feature.year} · {feature.genres?.slice(0, 2).join(", ")}
                    </span>
                  </Link>
                )}
              </div>
            </div>
          </div>
          <div className="nav__item">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load of the landing page */}
            <a className="nav__link" href="/#method">Method</a>
          </div>
          <div className="nav__item">
            <Link className="nav__link" href={user ? "/profile/preferences" : "/auth?tab=register"}>Taste</Link>
          </div>
          <div className="nav__item">
            <Link className="nav__link" href="/profile">Profile</Link>
          </div>
          {user?.is_admin && (
            <div className="nav__item">
              <Link className="nav__link" href="/admin">Admin</Link>
            </div>
          )}
        </nav>
        <div className="nav__actions">
          <span className="nav__status" title={health ? "The recommender is online" : "The recommender is offline"}>
            <i data-on={health === true ? "1" : health === false ? "0" : ""} aria-hidden="true"></i>
            {health === null ? "Checking" : health ? "Online" : "Offline"}
          </span>
          {user ? (
            <button type="button" className="nav__link" onClick={logout}>Sign out</button>
          ) : (
            <Link className="nav__link" href="/auth?tab=login">Sign in</Link>
          )}
          <Link className="btn btn--primary" href={mainHref}>
            {user ? "Edit your taste profile" : "Build your taste profile"}
          </Link>
        </div>
        <button className="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  );
}

function shelfLine(id: string) {
  switch (id) {
    case "trending": return "Released in the last three months";
    case "action": return "Chases, fights and heists";
    case "drama": return "Character stories, rated well";
    case "comedy": return "Films people rate as funny";
    case "scifi": return "Space, time and other worlds";
    case "thriller": return "Crime, suspense and twists";
    default: return "";
  }
}
