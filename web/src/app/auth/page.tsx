"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";
import { MovieCard } from "@/lib/types";

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultTab = searchParams.get("tab") === "register" ? "register" : "login";

  const [tab, setTab] = useState<"login" | "register">(defaultTab);
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [posters, setPosters] = useState<MovieCard[]>([]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // the nav links change ?tab= without a remount: follow them during render, not in an effect
  const [shownDefault, setShownDefault] = useState(defaultTab);
  if (shownDefault !== defaultTab) {
    setShownDefault(defaultTab);
    setTab(defaultTab);
    setError(null);
  }
  const switchTab = (t: "login" | "register") => {
    setTab(t);
    setError(null);
  };
  useEffect(() => {
    api
      .recommend({ filters: { year_from: 1960 }, n: 12 })
      .then((r) => setPosters(r.results.filter((m) => m.poster_path).slice(0, 6)))
      .catch(() => setPosters([]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (tab === "register") {
        if (password !== confirmPassword) throw new Error("The two passwords are not the same.");
        if (password.length < 8) throw new Error("Use a password of 8 characters or more.");
        await api.register({ username, email, password });
      }
      const formData = new FormData();
      formData.append("username", email);
      formData.append("password", password);
      const res = await api.login(formData);
      await login(res.access_token);
      router.push(tab === "register" ? "/profile/preferences" : "/browse");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const isRegister = tab === "register";

  return (
    <div className="app auth">
      <div className="wrap grid gap-16 lg:grid-cols-2 items-start">
        <div className="grid gap-8 max-w-[480px]">
          <div className="app-head !mb-0">
            <p className="eyebrow">{isRegister ? "New account" : "Welcome back"}</p>
            <h1>{isRegister ? "Build your taste profile" : "Sign in to your picks"}</h1>
            <p>
              {isRegister
                ? "Make an account, then tell Irfan the films, genres and people you like. Your list starts from there."
                : "Your taste profile and the hundred films ranked for you are waiting."}
            </p>
          </div>

          <div className="auth__tabs" role="group" aria-label="Account">
            <button type="button" aria-pressed={!isRegister} onClick={() => switchTab("login")}>Sign in</button>
            <button type="button" aria-pressed={isRegister} onClick={() => switchTab("register")}>Create an account</button>
          </div>

          <form onSubmit={handleSubmit} className="grid gap-5" noValidate={false}>
            {isRegister && (
              <div>
                <label className="label" htmlFor="a-user">Username</label>
                <input id="a-user" className="input" type="text" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
              </div>
            )}
            <div>
              <label className="label" htmlFor="a-email">Email</label>
              <input id="a-email" className="input" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="a-pass">Password</label>
              <input id="a-pass" className="input" type="password" autoComplete={isRegister ? "new-password" : "current-password"} required minLength={isRegister ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={isRegister ? "a-pass-hint" : undefined} />
              {isRegister && <p id="a-pass-hint" className="text-sm text-muted mt-2">Eight characters or more.</p>}
            </div>
            {isRegister && (
              <div>
                <label className="label" htmlFor="a-pass2">Password again</label>
                <input id="a-pass2" className="input" type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
            )}

            {error && (
              <p className="text-danger text-[15px]" role="alert">{error}</p>
            )}

            <div className="btn-row">
              <button type="submit" className="btn btn--primary" disabled={loading}>
                {loading ? "One moment" : isRegister ? "Create the account" : "Sign in"}
              </button>
            </div>
          </form>
        </div>

        <div className="auth__wall" aria-hidden="true">
          {posters.length > 0
            ? posters.map((m) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={m.movie_id} src={`https://image.tmdb.org/t/p/w342${m.poster_path}`} alt="" />
              ))
            : Array.from({ length: 6 }).map((_, i) => <span key={i} className="skeleton" />)}
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="app" />}>
      <AuthForm />
    </Suspense>
  );
}
