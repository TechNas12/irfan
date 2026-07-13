export default function BotConnectorPage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="border-b border-[#2A2A2A]/40 pb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-gold-gradient mb-2">
            Bot Connector
          </h1>
          <p className="text-[#A0A0A0]">
            Link your Telegram or Discord accounts.
          </p>
        </div>
        <span className="bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] text-[var(--profile-accent)] text-xs font-medium rounded-full px-3 py-1 ring-1 ring-inset ring-[color-mix(in_srgb,var(--profile-accent)_20%,transparent)]">
          Coming Soon
        </span>
      </div>

      <div className="bg-[#0A0A0A]/30 border border-[#2A2A2A]/40 rounded-xl p-8 text-center opacity-70">
        <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 mx-auto text-[#A0A0A0] mb-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 0 1 7 7h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1H2a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a7 7 0 0 1 7-7h1V5.73c-.6-.34-1-.99-1-1.73a2 2 0 0 1 2-2z"></path>
          <path d="M9 14h.01"></path>
          <path d="M15 14h.01"></path>
        </svg>
        <h3 className="text-lg font-medium text-[#FAFAFA] mb-2">Automated Recommendations</h3>
        <p className="text-[#A0A0A0] max-w-md mx-auto">
          Integrate with our Telegram bot to receive daily recommendations and easily add movies to your watchlist right from your chat.
        </p>
      </div>
    </div>
  );
}
