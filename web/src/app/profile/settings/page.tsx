"use client";

import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";
import Image from "next/image";
import { AVATAR_PRESETS, getAvatarUrl } from "@/lib/avatars";


const COLOR_SWATCHES = [
  { id: "amber", hex: "#E0A45A", label: "Amber" },
  { id: "ochre", hex: "#C9A227", label: "Ochre" },
  { id: "clay", hex: "#C4704F", label: "Clay" },
  { id: "rose", hex: "#D08A86", label: "Dusty rose" },
  { id: "sage", hex: "#8FAE7E", label: "Sage" },
  { id: "teal", hex: "#5FA3A0", label: "Lagoon" },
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
  const [selectedColor, setSelectedColor] = useState(user?.accent_color || "#E0A45A");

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
      <div className="border-b border-edge/40 pb-6">
        <h1 className="text-3xl font-sans text-[var(--profile-accent)] mb-2">
          Settings
        </h1>
        <p className="text-muted">Customize how Irfan looks and feels for you.</p>
      </div>

      <div className="space-y-10 max-w-3xl">
        {/* Avatar Selection */}
        <section className="space-y-4">
          <h2 className="text-xl font-sans text-ink">Avatar</h2>
          <p className="text-sm text-muted mb-4">Choose your favorite bot.</p>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {AVATAR_PRESETS.map((seed) => (
              <button
                key={seed.id}
                onClick={() => setSelectedStyle(seed.id)}
                className={`relative flex flex-col items-center gap-3 p-4 rounded-xl border transition-all ${selectedStyle === seed.id
                  ? "border-[var(--profile-accent)] bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] ring-1 ring-[var(--profile-accent)]"
                  : "border-edge bg-ground/50 hover:border-muted"
                  }`}
              >
                <div className="relative w-16 h-16 rounded-full overflow-hidden bg-surface">
                  <Image
                    src={getAvatarUrl(seed.id, selectedColor)}
                    alt={seed.label}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
                <span className={`text-xs font-medium ${selectedStyle === seed.id ? "text-[var(--profile-accent)]" : "text-muted"}`}>
                  {seed.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Accent Color Selection */}
        <section className="space-y-4">
          <h2 className="text-xl font-sans text-ink">Accent Color</h2>
          <p className="text-sm text-muted mb-4">Choose a highlight color for your dashboard.</p>

          <div className="flex flex-wrap gap-4">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch.id}
                onClick={() => setSelectedColor(swatch.hex)}
                className={`group flex items-center gap-3 p-3 rounded-lg border transition-all ${selectedColor.toUpperCase() === swatch.hex.toUpperCase()
                  ? "border-[var(--profile-accent)] bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] ring-1 ring-[var(--profile-accent)]"
                  : "border-edge bg-ground/50 hover:border-muted"
                  }`}
              >
                <div
                  className="w-6 h-6 rounded-full shadow-inner border border-white/10"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className={`text-sm ${selectedColor.toUpperCase() === swatch.hex.toUpperCase() ? "text-[var(--profile-accent)]" : "text-ink"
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
            className="px-6 py-3 bg-[var(--profile-accent)] hover:opacity-90 text-ground font-medium rounded-lg transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-ground/30 border-t-ground rounded-full animate-spin"></div>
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
