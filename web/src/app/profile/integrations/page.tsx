"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";

export default function IntegrationsPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<{ connected: boolean; telegram_chat_id?: string } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = async () => {
    try {
      const data = await api.getTelegramStatus();
      setStatus(data);
    } catch (err: any) {
      setError(err.message || "Failed to load integration status.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleConnect = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await api.getTelegramLink();
      window.open(res.url, "_blank");
      
      // Poll for status update after a short delay since user will be in Telegram
      const interval = setInterval(async () => {
        try {
          const newStatus = await api.getTelegramStatus();
          if (newStatus.connected) {
            setStatus(newStatus);
            clearInterval(interval);
            setActionLoading(false);
          }
        } catch (e) {
          // ignore polling errors
        }
      }, 5000);
      
      // Stop polling after 5 minutes
      setTimeout(() => {
        clearInterval(interval);
        setActionLoading(false);
      }, 300000);
      
    } catch (err: any) {
      setError(err.message || "Failed to generate connection link.");
      setActionLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setActionLoading(true);
    setError(null);
    try {
      await api.disconnectTelegram();
      setStatus({ connected: false });
    } catch (err: any) {
      setError(err.message || "Failed to disconnect Telegram.");
    } finally {
      setActionLoading(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-12 animate-fade-in-up">
      <div className="border-b border-[#2A2A2A]/40 pb-6">
        <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-[var(--profile-accent)] mb-2">
          Integrations
        </h1>
        <p className="text-[#A0A0A0]">Connect Irfan with your favorite services.</p>
      </div>

      <div className="space-y-6 max-w-3xl">
        {/* Telegram Card */}
        <section className="glass-card rounded-2xl p-6 border border-[#2A2A2A]/40 bg-[#0A0A0A]/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#2AABEE]/10 flex items-center justify-center flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2AABEE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21.198 2.433a2.242 2.242 0 0 0-1.022.215l-18.064 7.106a2.164 2.164 0 0 0-1.127 1.956 2.139 2.139 0 0 0 1.258 1.93l4.636 1.83 2.193 6.903a1.764 1.764 0 0 0 1.543 1.218 1.802 1.802 0 0 0 1.554-.741l2.846-3.766 5.372 4.092a2.312 2.312 0 0 0 2.212.28 2.22 2.22 0 0 0 1.34-1.611l4.238-18.423a2.261 2.261 0 0 0-.17-1.579 2.164 2.164 0 0 0-1.398-1.282l-5.405-1.128Z"/>
                </svg>
              </div>
              
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h2 className="text-xl font-medium text-[#FAFAFA]">Telegram Bot</h2>
                  {loading ? (
                    <span className="text-xs text-[#A0A0A0] bg-[#2A2A2A]/40 px-2 py-1 rounded-md animate-pulse">Checking...</span>
                  ) : status?.connected ? (
                    <span className="text-xs font-medium text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 px-2 py-1 rounded-md">Connected</span>
                  ) : (
                    <span className="text-xs font-medium text-[#A0A0A0] bg-[#2A2A2A]/40 px-2 py-1 rounded-md">Not Connected</span>
                  )}
                </div>
                <p className="text-sm text-[#A0A0A0] leading-relaxed">
                  Link your Telegram account to interact with Irfan directly from your phone. 
                  Get movie recommendations, rate films, and manage your watchlist on the go.
                </p>
                {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
              </div>
            </div>

            <div className="flex-shrink-0">
              {loading ? null : status?.connected ? (
                <button
                  onClick={handleDisconnect}
                  disabled={actionLoading}
                  className="w-full sm:w-auto px-4 py-2 border border-red-500/30 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors text-sm font-medium disabled:opacity-50"
                >
                  {actionLoading ? "Disconnecting..." : "Disconnect"}
                </button>
              ) : (
                <button
                  onClick={handleConnect}
                  disabled={actionLoading}
                  className="w-full sm:w-auto px-4 py-2 bg-[#2AABEE] hover:bg-[#2AABEE]/90 text-white rounded-lg transition-colors text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {actionLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      Connecting...
                    </>
                  ) : (
                    "Connect Telegram"
                  )}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
