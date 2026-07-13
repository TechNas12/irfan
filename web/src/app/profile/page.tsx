"use client";

import { useAuth } from "@/lib/AuthContext";

export default function ProfileOverviewPage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="border-b border-[#2A2A2A]/40 pb-6">
        <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-gold-gradient mb-2">
          Overview
        </h1>
        <p className="text-[#A0A0A0]">
          Welcome back, {user.username}. Here's a summary of your Irfan profile.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Placeholder Stats */}
        <div className="bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl p-6">
          <p className="text-[#A0A0A0] text-sm mb-1">Movies Rated</p>
          <p className="text-3xl font-jetbrains text-[#FAFAFA]">0</p>
        </div>
        <div className="bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl p-6">
          <p className="text-[#A0A0A0] text-sm mb-1">Watchlist</p>
          <p className="text-3xl font-jetbrains text-[#FAFAFA]">0</p>
        </div>
      </div>

      <div className="gold-flourish my-8"></div>

      <div className="bg-[color-mix(in_srgb,var(--profile-accent)_5%,transparent)] border border-[color-mix(in_srgb,var(--profile-accent)_20%,transparent)] rounded-xl p-6 flex flex-col items-center justify-center text-center">
        <div className="w-12 h-12 rounded-full bg-[color-mix(in_srgb,var(--profile-accent)_20%,transparent)] flex items-center justify-center mb-4 text-[var(--profile-accent)]">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20h9"></path>
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
          </svg>
        </div>
        <h3 className="text-[#FAFAFA] font-medium mb-2">Complete Your Profile</h3>
        <p className="text-[#A0A0A0] text-sm mb-4 max-w-md">
          Head over to Preferences to tailor your movie recommendations by selecting your favorite genres and languages.
        </p>
      </div>
    </div>
  );
}
