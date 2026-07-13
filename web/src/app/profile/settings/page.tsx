"use client";

import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";
import Image from "next/image";
import { AVATAR_PRESETS, getAvatarUrl } from "@/lib/avatars";


const COLOR_SWATCHES = [
  { id: "gold", hex: "#D4A017", label: "Signature Gold" },
  { id: "emerald", hex: "#10B981", label: "Emerald Green" },
  { id: "cyan", hex: "#06B6D4", label: "Neon Cyan" },
  { id: "amethyst", hex: "#8B5CF6", label: "Amethyst Purple" },
  { id: "crimson", hex: "#E11D48", label: "Crimson Red" },
  { id: "orange", hex: "#F97316", label: "Sunset Orange" },
];

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Local state for instant preview
  const [selectedStyle, setSelectedStyle] = useState(
    user?.avatar_style && user.avatar_style !== "bottts-neutral" ? user.avatar_style : "ComedySpark"
  );
  const [selectedColor, setSelectedColor] = useState(user?.accent_color || "#D4A017");

  const handleSave = async () => {
    setSaving(true);
    setSuccess(false);
    setError(null);

    try {
      await api.updateProfile({
        avatar_style: selectedStyle,
        accent_color: selectedColor,
      });
      // Update global context so the layout updates immediately
      updateUser({
        avatar_style: selectedStyle,
        accent_color: selectedColor,
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-12 animate-fade-in-up">
      <div className="border-b border-[#2A2A2A]/40 pb-6">
        <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-[var(--profile-accent)] mb-2">
          Settings
        </h1>
        <p className="text-[#A0A0A0]">Customize how Irfan looks and feels for you.</p>
      </div>

      <div className="space-y-10 max-w-3xl">
        {/* Avatar Selection */}
        <section className="space-y-4">
          <h2 className="text-xl font-[family-name:var(--font-cormorant)] text-[#FAFAFA]">Avatar</h2>
          <p className="text-sm text-[#A0A0A0] mb-4">Choose your favorite bot.</p>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {AVATAR_PRESETS.map((seed) => (
              <button
                key={seed.id}
                onClick={() => setSelectedStyle(seed.id)}
                className={`relative flex flex-col items-center gap-3 p-4 rounded-xl border transition-all ${selectedStyle === seed.id
                  ? "border-[var(--profile-accent)] bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] ring-1 ring-[var(--profile-accent)]"
                  : "border-[#2A2A2A] bg-[#0A0A0A]/50 hover:border-[#4A4A4A]"
                  }`}
              >
                <div className="relative w-16 h-16 rounded-full overflow-hidden bg-[#141414]">
                  <Image
                    src={getAvatarUrl(seed.id, selectedColor)}
                    alt={seed.label}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
                <span className={`text-xs font-medium ${selectedStyle === seed.id ? "text-[var(--profile-accent)]" : "text-[#A0A0A0]"}`}>
                  {seed.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Accent Color Selection */}
        <section className="space-y-4">
          <h2 className="text-xl font-[family-name:var(--font-cormorant)] text-[#FAFAFA]">Accent Color</h2>
          <p className="text-sm text-[#A0A0A0] mb-4">Choose a highlight color for your dashboard.</p>

          <div className="flex flex-wrap gap-4">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch.id}
                onClick={() => setSelectedColor(swatch.hex)}
                className={`group flex items-center gap-3 p-3 rounded-lg border transition-all ${selectedColor.toUpperCase() === swatch.hex.toUpperCase()
                  ? "border-[var(--profile-accent)] bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] ring-1 ring-[var(--profile-accent)]"
                  : "border-[#2A2A2A] bg-[#0A0A0A]/50 hover:border-[#4A4A4A]"
                  }`}
              >
                <div
                  className="w-6 h-6 rounded-full shadow-inner border border-white/10"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className={`text-sm ${selectedColor.toUpperCase() === swatch.hex.toUpperCase() ? "text-[var(--profile-accent)]" : "text-[#FAFAFA]"
                  }`}>
                  {swatch.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        <div className="gold-flourish pt-4"></div>

        {/* Actions */}
        <div className="flex items-center gap-4">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-3 bg-[var(--profile-accent)] hover:opacity-90 text-[#0A0A0A] font-medium rounded-lg transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-[#0A0A0A]/30 border-t-[#0A0A0A] rounded-full animate-spin"></div>
                Saving...
              </>
            ) : (
              "Save Settings"
            )}
          </button>

          {success && (
            <span className="text-emerald-400 text-sm flex items-center gap-1 animate-fade-in">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              Settings saved!
            </span>
          )}

          {error && (
            <span className="text-red-400 text-sm">{error}</span>
          )}
        </div>
      </div>
    </div>
  );
}
