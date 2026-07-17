"use client";

import { useState, useEffect } from "react";
import { api } from "@/lib/api";

export default function DatabaseDetailsPage() {
  const [activeTab, setActiveTab] = useState<"stats" | "working">("stats");
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const data = await api.getDbStats();
        setStats(data);
      } catch (error) {
        console.error("Failed to load db stats", error);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <div className="w-12 h-12 border-2 border-[var(--profile-accent)] border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-[#A0A0A0] text-sm animate-pulse">Loading database insights...</p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-red-400">
        Failed to load database statistics.
      </div>
    );
  }

  const { counts, timeline, top_languages, model_info } = stats;
  const topLanguageCount = top_languages.length > 0 ? top_languages[0].count : 1;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="border-b border-[#2A2A2A]/40 pb-6">
        <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-gold-gradient mb-2">
          Database & Engine
        </h1>
        <p className="text-[#A0A0A0]">
          Live statistics and architecture overview of the Irfan recommendation engine.
        </p>
      </div>

      {/* Tabs Control */}
      <div className="flex items-center gap-4 border-b border-[#2A2A2A]/40 pb-px">
        <button
          onClick={() => setActiveTab("stats")}
          className={`pb-3 text-sm font-medium transition-colors duration-200 border-b-2 ${
            activeTab === "stats"
              ? "border-[var(--profile-accent)] text-[var(--profile-accent)]"
              : "border-transparent text-[#A0A0A0] hover:text-[#FAFAFA]"
          }`}
        >
          Core Statistics
        </button>
        <button
          onClick={() => setActiveTab("working")}
          className={`pb-3 text-sm font-medium transition-colors duration-200 border-b-2 ${
            activeTab === "working"
              ? "border-[var(--profile-accent)] text-[var(--profile-accent)]"
              : "border-transparent text-[#A0A0A0] hover:text-[#FAFAFA]"
          }`}
        >
          Working
        </button>
      </div>

      {activeTab === "stats" && (
        <div className="space-y-12 animate-fade-in">
          {/* Section 1: Core Stats Grid */}
          <InfoBlock title="Core Statistics">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <StatCard icon={FilmIcon} value={counts.movies} label="Movies" />
              <StatCard icon={MaskIcon} value={counts.genres} label="Genres" />
              <StatCard icon={KeyIcon} value={counts.keywords} label="Keywords" />
              <StatCard icon={UsersIcon} value={counts.people} label="People" />
              <StatCard icon={GlobeIcon} value={counts.countries} label="Countries" />
              <StatCard icon={BoxIcon} value={counts.collections} label="Collections" />
            </div>
          </InfoBlock>

          {/* Timeline & File Meta */}
          <InfoBlock title="Database Meta">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8">
              <div>
                <p className="text-sm text-[#A0A0A0] mb-1">Newest Movie</p>
                <p className="font-jetbrains text-[var(--profile-accent)]">{timeline.newest_movie || "N/A"}</p>
              </div>
              <div>
                <p className="text-sm text-[#A0A0A0] mb-1">Oldest Movie</p>
                <p className="font-jetbrains text-[var(--profile-accent)]">{timeline.oldest_movie || "N/A"}</p>
              </div>
              <div>
                <p className="text-sm text-[#A0A0A0] mb-1">DB File Size</p>
                <p className="font-jetbrains text-[#FAFAFA]">{timeline.db_size_mb} MB</p>
              </div>
              <div>
                <p className="text-sm text-[#A0A0A0] mb-1">Last Modified</p>
                <p className="font-jetbrains text-[#FAFAFA]">
                  {new Date(timeline.db_last_modified).toLocaleString()}
                </p>
              </div>
            </div>
          </InfoBlock>

          {/* Language Distribution */}
          <InfoBlock title="Language Distribution">
            <div className="space-y-4">
              {top_languages.map((lang: any) => {
                const width = Math.max((lang.count / topLanguageCount) * 100, 2);
                return (
                  <div key={lang.language} className="flex items-center gap-4">
                    <span className="w-8 text-sm font-medium text-[#A0A0A0] uppercase text-right">{lang.language}</span>
                    <div className="flex-1 h-3 bg-[#141414] rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-[color-mix(in_srgb,var(--profile-accent)_60%,transparent)] to-[var(--profile-accent)] rounded-full" 
                        style={{ width: `${width}%` }}
                      />
                    </div>
                    <span className="w-12 text-xs font-jetbrains text-[#FAFAFA] text-right">
                      {lang.count.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </InfoBlock>
        </div>
      )}

      {activeTab === "working" && (
        <div className="space-y-12 animate-fade-in">
          <div className="gold-flourish"></div>

          {/* Section 2: How the Engine Works */}
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl font-[family-name:var(--font-cormorant)] text-gold-gradient mb-2">
                How the Engine Works
              </h2>
              <p className="text-[#A0A0A0] text-sm max-w-2xl">
                Irfan uses a Hybrid Recommendation approach, blending a robust Content-Based model with Collaborative Filtering signals, optimized with Bayesian averaging.
              </p>
            </div>

            {/* Architecture Diagram */}
            <InfoBlock title="Architecture Diagram">
              <div className="flex flex-col items-center">
              <div className="flex flex-col md:flex-row items-center md:items-start justify-center w-full gap-8 md:gap-16">
                
                {/* Content Model Box */}
                <div className="flex flex-col items-center z-10">
                  <div className="bg-[#141414] border-2 border-[var(--profile-accent)] rounded-xl p-5 w-48 text-center shadow-[0_0_20px_rgba(212,160,23,0.15)]">
                    <h4 className="font-semibold text-[#FAFAFA] mb-1">Content-Based</h4>
                    <p className="text-xs text-[var(--profile-accent)] font-jetbrains mb-3">({model_info.hybrid_blend.content * 100}%)</p>
                    <div className="text-[10px] text-[#A0A0A0] space-y-1">
                      <p>TF-IDF + {model_info.sentence_model}</p>
                      <p>L2 Normalized Dot Product</p>
                      <p>Shape: {model_info.content_shape.join(' × ')}</p>
                    </div>
                  </div>
                  <div className="h-8 w-0.5 bg-[color-mix(in_srgb,var(--profile-accent)_50%,transparent)] mt-4 md:hidden"></div>
                </div>

                {/* Collaborative Model Box */}
                <div className="flex flex-col items-center z-10">
                  <div className="bg-[#141414] border-2 border-[var(--profile-accent)] rounded-xl p-5 w-48 text-center shadow-[0_0_20px_rgba(212,160,23,0.15)]">
                    <h4 className="font-semibold text-[#FAFAFA] mb-1">Collaborative</h4>
                    <p className="text-xs text-[var(--profile-accent)] font-jetbrains mb-3">({model_info.hybrid_blend.collaborative * 100}%)</p>
                    <div className="text-[10px] text-[#A0A0A0] space-y-1">
                      <p>ALS Matrix Factorization</p>
                      <p>{model_info.als_hyperparameters.factors} dimensions</p>
                      <p>Shape: {model_info.collab_shape.join(' × ')}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Connectors (Desktop) */}
              <div className="hidden md:flex w-full max-w-sm mx-auto relative h-12">
                <div className="absolute top-0 left-1/4 w-0.5 h-12 bg-gradient-to-b from-[color-mix(in_srgb,var(--profile-accent)_80%,transparent)] to-[var(--profile-accent)]"></div>
                <div className="absolute top-0 right-1/4 w-0.5 h-12 bg-gradient-to-b from-[color-mix(in_srgb,var(--profile-accent)_80%,transparent)] to-[var(--profile-accent)]"></div>
                <div className="absolute top-full left-1/4 right-1/4 h-0.5 bg-[var(--profile-accent)]"></div>
                <div className="absolute top-full left-1/2 -ml-0.5 w-0.5 h-8 bg-[var(--profile-accent)]">
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-[var(--profile-accent)]"></div>
                </div>
              </div>
              
              <div className="h-8 w-0.5 bg-[var(--profile-accent)] md:hidden relative mt-4">
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-[var(--profile-accent)]"></div>
              </div>

              {/* Hybrid Blender */}
              <div className="bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] border border-[var(--profile-accent)] rounded-xl p-5 w-64 text-center mt-8 md:mt-10 z-10 backdrop-blur-md">
                <h4 className="font-semibold text-[var(--profile-accent)] mb-1">Hybrid Blender</h4>
                <p className="text-xs text-[#FAFAFA]">+ Bayesian Preference Boost</p>
              </div>
              </div>
            </InfoBlock>

            {/* Feature Weights Chart */}
            <InfoBlock title="Content Feature Weights">
              <div className="space-y-4">
                {Object.entries(model_info.weights)
                  .sort(([, a], [, b]) => (b as number) - (a as number))
                  .map(([feature, weight]: [string, any]) => {
                    const maxWeight = 4.0; // Hardcoded from known max
                    const width = (weight / maxWeight) * 100;
                    return (
                      <div key={feature} className="flex items-center gap-4">
                        <span className="w-20 text-sm font-medium text-[#A0A0A0] capitalize">{feature}</span>
                        <div className="flex-1 h-2 bg-[#141414] rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-[var(--profile-accent)] rounded-full opacity-80" 
                            style={{ width: `${width}%` }}
                          />
                        </div>
                        <span className="w-12 text-xs font-jetbrains text-[#FAFAFA] text-right">
                          {weight.toFixed(1)}x
                        </span>
                      </div>
                    );
                  })}
              </div>
            </InfoBlock>

            {/* Formula Block */}
            <InfoBlock title="Scoring Formula">
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] rounded-xl p-6 font-jetbrains text-sm overflow-x-auto">
                <div className="flex items-center gap-2 min-w-max">
                  <span className="text-[#FAFAFA]">final_score</span>
                  <span className="text-[var(--profile-accent)]">=</span>
                  <span className="text-sky-300">(0.6 * collaborative_score)</span>
                  <span className="text-[var(--profile-accent)]">+</span>
                  <span className="text-emerald-300">(0.4 * content_score)</span>
                </div>
                <div className="flex items-center gap-2 mt-3 min-w-max">
                  <span className="text-[#A0A0A0]">if collaborative_score == 0:</span>
                </div>
                <div className="flex items-center gap-2 ml-4 min-w-max">
                  <span className="text-[#FAFAFA]">final_score</span>
                  <span className="text-[var(--profile-accent)]">=</span>
                  <span className="text-emerald-300">content_score</span>
                  <span className="text-[var(--profile-accent)]">*</span>
                  <span className="text-purple-300">(1 + 0.1 * bayesian_pref_score)</span>
                </div>
              </div>
            </InfoBlock>

          </div>
        </div>
      )}
    </div>
  );
}

// Helper Component
const InfoBlock = ({ children, title }: { children: React.ReactNode; title?: string }) => (
  <div className="w-full bg-[#111111]/80 backdrop-blur-xl border border-[#2A2A2A]/50 rounded-2xl shadow-2xl overflow-hidden relative">
    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[var(--profile-accent)] to-transparent opacity-50"></div>
    <div className="p-6 md:p-8">
      {title && <h2 className="text-xl font-[family-name:var(--font-cormorant)] text-[#FAFAFA] mb-6">{title}</h2>}
      {children}
    </div>
  </div>
);

// Helper Icons
const StatCard = ({ icon: Icon, value, label }: { icon: any, value: number, label: string }) => (
  <div className="bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl p-5 flex flex-col">
    <div className="flex items-center gap-3 mb-3">
      <div className="w-8 h-8 rounded bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] flex items-center justify-center text-[var(--profile-accent)]">
        <Icon />
      </div>
      <span className="text-sm text-[#A0A0A0] font-medium">{label}</span>
    </div>
    <span className="text-3xl font-jetbrains text-[#FAFAFA]">
      {value.toLocaleString()}
    </span>
  </div>
);

const FilmIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line><line x1="2" y1="7" x2="7" y2="7"></line><line x1="2" y1="17" x2="7" y2="17"></line><line x1="17" y1="17" x2="22" y2="17"></line><line x1="17" y1="7" x2="22" y2="7"></line></svg>
);
const MaskIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4c-5.5 0-10 4.5-10 10s4.5 10 10 10 10-4.5 10-10S17.5 4 12 4z"></path><path d="M12 21.5c-4-2-6-6.5-6-11 0-3.5 2.5-6.5 6-7.5"></path><circle cx="9" cy="11" r="1.5"></circle><circle cx="15" cy="11" r="1.5"></circle><path d="M9 16c1.5-1 4.5-1 6 0"></path></svg>
);
const KeyIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path></svg>
);
const UsersIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
);
const GlobeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
);
const BoxIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
);
