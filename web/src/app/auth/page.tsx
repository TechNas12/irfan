"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultTab = searchParams.get("tab") === "register" ? "register" : "login";
  
  const [tab, setTab] = useState<"login" | "register">(defaultTab);
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Login fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  
  // Register fields
  const [username, setUsername] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    setError(null);
  }, [tab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (tab === "login") {
        const formData = new FormData();
        formData.append("username", email);
        formData.append("password", password);
        
        const res = await api.login(formData);
        await login(res.access_token);
        router.push("/");
      } else {
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match");
        }
        if (password.length < 8) {
          throw new Error("Password must be at least 8 characters long");
        }
        
        await api.register({
          username,
          email,
          password
        });
        
        // Auto-login after register
        const formData = new FormData();
        formData.append("username", email);
        formData.append("password", password);
        
        const res = await api.login(formData);
        await login(res.access_token);
        router.push("/");
      }
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center pt-10 px-4">
      <div className="w-full max-w-md bg-[#111111]/80 backdrop-blur-xl border border-[#2A2A2A]/50 rounded-2xl shadow-2xl overflow-hidden relative">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#D4A017] to-transparent opacity-50"></div>
        
        <div className="p-8">
          <h2 className="text-3xl font-[family-name:var(--font-cormorant)] text-center text-gold-gradient mb-8">
            {tab === "login" ? "Welcome Back" : "Join Irfan"}
          </h2>

          <div className="flex mb-8 bg-[#0A0A0A] rounded-lg p-1">
            <button
              type="button"
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${
                tab === "login"
                  ? "bg-[#2A2A2A]/60 text-[#D4A017] shadow-sm"
                  : "text-[#A0A0A0] hover:text-[#FAFAFA]"
              }`}
              onClick={() => setTab("login")}
            >
              Log In
            </button>
            <button
              type="button"
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${
                tab === "register"
                  ? "bg-[#2A2A2A]/60 text-[#D4A017] shadow-sm"
                  : "text-[#A0A0A0] hover:text-[#FAFAFA]"
              }`}
              onClick={() => setTab("register")}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg text-center">
                {error}
              </div>
            )}

            {tab === "register" && (
              <div>
                <label className="block text-sm font-medium text-[#A0A0A0] mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-4 py-2 bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50 focus:ring-1 focus:ring-[#D4A017]/50 transition-colors"
                  placeholder="Enter a username"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[#A0A0A0] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2 bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50 focus:ring-1 focus:ring-[#D4A017]/50 transition-colors"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#A0A0A0] mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2 bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50 focus:ring-1 focus:ring-[#D4A017]/50 transition-colors"
                placeholder={tab === "register" ? "Min. 8 characters" : "••••••••"}
                minLength={tab === "register" ? 8 : undefined}
              />
            </div>

            {tab === "register" && (
              <div>
                <label className="block text-sm font-medium text-[#A0A0A0] mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-2 bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50 focus:ring-1 focus:ring-[#D4A017]/50 transition-colors"
                  placeholder="••••••••"
                  minLength={8}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 mt-6 bg-[#D4A017]/90 hover:bg-[#D4A017] text-[#0A0A0A] font-medium rounded-lg transition-all duration-300 transform hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
            >
              {loading ? "Processing..." : tab === "login" ? "Log In" : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="w-8 h-8 border-2 border-[#D4A017] border-t-transparent rounded-full animate-spin"></div></div>}>
      <AuthForm />
    </Suspense>
  );
}
