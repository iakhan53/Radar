import { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { INDUSTRIES } from '../data/seedData';
import { Innovation, MaturityStage } from '../types';
import { getIndustryName, getIndustryShortName, isSafeHttpUrl } from '../utils/intelligence';

interface ExplorerViewProps {
  innovations: Innovation[];
  selectedInnovation: Innovation | null;
  onSelectInnovation: (item: Innovation | null) => void;
}

const STAGE_OPTIONS: Array<{ value: 'all' | MaturityStage; label: string }> = [
  { value: 'all', label: 'All Stages' },
  { value: 'research', label: 'Research' },
  { value: 'prototype', label: 'Prototype' },
  { value: 'pilot', label: 'Pilot' },
  { value: 'commercial', label: 'Commercial' },
];

export function ExplorerView({
  innovations,
  selectedInnovation,
  onSelectInnovation,
}: ExplorerViewProps) {
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('all');
  const [stage, setStage] = useState<'all' | MaturityStage>('all');
  const [minScore, setMinScore] = useState(5.0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return innovations
      .filter((item) => {
        if (industry !== 'all' && item.industrySlug !== industry) return false;
        if (stage !== 'all' && item.maturityStage !== stage) return false;
        if (item.innovationScore < minScore) return false;
        if (q) {
          const hay = `${item.title} ${item.summary} ${item.sourceName} ${item.subcategory}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.innovationScore - a.innovationScore);
  }, [innovations, search, industry, stage, minScore]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label htmlFor="explorer-search" className="block text-xs font-medium text-[#475569] mb-1.5">
              Search innovations
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="explorer-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, technology, or source..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <label htmlFor="explorer-industry" className="block text-xs font-medium text-[#475569] mb-1.5">
              Industry category
            </label>
            <select
              id="explorer-industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
            >
              <option value="all">All Supported Industries</option>
              {INDUSTRIES.map((ind) => (
                <option key={ind.slug} value={ind.slug}>
                  {ind.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label htmlFor="explorer-score" className="flex items-center justify-between text-xs font-medium text-[#475569] mb-1.5">
              <span>Min score</span>
              <span className="font-mono tabular-nums text-[#0F172A]">{minScore.toFixed(1)}/10</span>
            </label>
            <input
              id="explorer-score"
              type="range"
              min={1}
              max={9.5}
              step={0.5}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="w-full accent-[#0F3D5E]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#F1F5F9]">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-md">
            {STAGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setStage(opt.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stage === opt.value
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="text-xs text-[#64748B] font-mono tabular-nums">
            Showing {filtered.length} of {innovations.length} items
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className={`${selectedInnovation ? 'xl:col-span-7' : 'xl:col-span-12'} bg-white border border-[#E2E8F0] rounded-lg overflow-hidden`}>
          {filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#0F172A]">No innovations match the current filters</p>
              <p className="text-xs text-[#64748B]">Lower the minimum score slider or choose All Stages to view more entries.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {filtered.map((item) => {
                const active = selectedInnovation?.id === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectInnovation(item)}
                    className={`w-full text-left px-6 py-4 transition-colors block cursor-pointer ${
                      active ? 'bg-[#F0F5F9]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-2">
                          <span>{getIndustryShortName(item.industrySlug)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{item.maturityStage}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.sourceName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.publishedAt.slice(0, 10)}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-[#0F172A] leading-snug">{item.title}</h3>
                        <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">{item.summary}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums text-base font-semibold text-[#0F3D5E]">
                          {item.innovationScore.toFixed(1)}
                        </div>
                        <div className="text-[11px] text-[#64748B]">score</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedInnovation && (
          <aside className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5 xl:sticky xl:top-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-[#64748B]">
                  {getIndustryName(selectedInnovation.industrySlug)} · <span className="capitalize">{selectedInnovation.maturityStage}</span>
                </div>
                <h2 className="text-lg font-semibold text-[#0F172A] leading-snug">
                  {selectedInnovation.title}
                </h2>
              </div>
              <button
                onClick={() => onSelectInnovation(null)}
                aria-label="Close detail view"
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-sm text-[#334155] leading-relaxed">
              {selectedInnovation.summary}
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E2E8F0] text-xs">
              <DetailRow label="What it is" text={selectedInnovation.whatItIs} />
              <DetailRow label="Problem solved" text={selectedInnovation.problemSolved} />
              <DetailRow label="How it works" text={selectedInnovation.howItWorks} />
              <DetailRow label="Industry impact" text={selectedInnovation.industryImpact} />
              <DetailRow label="Applications" text={selectedInnovation.applications} />
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">Transparent Score Breakdown</span>
                <span className="font-mono tabular-nums text-sm font-semibold text-[#0F3D5E]">
                  {selectedInnovation.innovationScore.toFixed(1)} / 10
                </span>
              </div>
              <ScoreBar label="Novelty (25%)" value={selectedInnovation.scores.novelty} />
              <ScoreBar label="Technical significance (25%)" value={selectedInnovation.scores.significance} />
              <ScoreBar label="Industry impact (20%)" value={selectedInnovation.scores.impact} />
              <ScoreBar label="Practical applicability (20%)" value={selectedInnovation.scores.applicability} />
              <ScoreBar label="Recency (10%)" value={selectedInnovation.scores.recency} />
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-4">
              <span className="text-xs text-[#64748B]">
                {selectedInnovation.sourceName} · {selectedInnovation.publishedAt.slice(0, 10)}
              </span>
              {isSafeHttpUrl(selectedInnovation.sourceUrl) && (
                <a
                  href={selectedInnovation.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#0F3D5E] text-white hover:bg-[#0B2D46] transition-colors whitespace-nowrap shrink-0"
                >
                  Original Source <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function DetailRow({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="font-medium text-[#0F172A] mb-0.5">{label}</div>
      <div className="text-[#475569] leading-relaxed">{text}</div>
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#475569]">{label}</span>
        <span className="font-mono tabular-nums text-[#0F172A]">{value.toFixed(1)}</span>
      </div>
      <div className="h-1.5 bg-[#EEF2F6] rounded-sm overflow-hidden">
        <div
          className="h-full bg-[#0F3D5E] rounded-sm"
          style={{ width: `${Math.min(100, Math.round(value * 10))}%` }}
        />
      </div>
    </div>
  );
}
