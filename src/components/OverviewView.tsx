import { ArrowRight, Download, RefreshCw } from 'lucide-react';
import {
  EmailLog,
  FeedSource,
  Innovation,
  NavSection,
  PipelineRunLog,
  Subscriber,
} from '../types';
import { getIndustryShortName } from '../utils/intelligence';

interface OverviewViewProps {
  innovations: Innovation[];
  subscribers: Subscriber[];
  sources: FeedSource[];
  emailLogs: EmailLog[];
  runLogs: PipelineRunLog[];
  isRunning: boolean;
  demoMode: boolean;
  onRunPipeline: (mode: 'demo' | 'live_rss') => void;
  onNavigate: (section: NavSection) => void;
  onSelectInnovation: (innovation: Innovation) => void;
}

export function OverviewView({
  innovations,
  subscribers,
  sources,
  emailLogs,
  runLogs,
  isRunning,
  demoMode,
  onRunPipeline,
  onNavigate,
  onSelectInnovation,
}: OverviewViewProps) {
  const activeVerified = subscribers.filter((s) => s.status === 'active' && s.verified).length;
  const enabledSources = sources.filter((s) => s.enabled).length;
  const latestRun = runLogs[0] ?? null;

  const industryCounts = new Map<string, number>();
  for (const item of innovations) {
    industryCounts.set(item.industrySlug, (industryCounts.get(item.industrySlug) ?? 0) + 1);
  }
  const sortedIndustries = Array.from(industryCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCount = Math.max(1, ...sortedIndustries.map(([, c]) => c));

  const topRecent = [...innovations]
    .sort((a, b) => b.innovationScore - a.innovationScore)
    .slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Masthead Split */}
      <div className="relative overflow-hidden rounded-lg bg-[#0F2940] text-white border border-[#1E3A54]">
        <img
          src="/src/assets/images/radar_masthead_banner_1798644938070.jpg"
          alt="Geometric radar arcs and topographic engineering grid"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1F30]/95 via-[#0F2940]/85 to-[#0F2940]/35" />
        <div className="relative z-10 p-6 md:p-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono text-[#A8C6E0] tracking-wide">
              Free &amp; Open-Source Stack · CrewAI · Ollama · Streamlit · SQLite
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
              Multi-industry innovation intelligence, ranked transparently
            </h1>
            <p className="text-sm text-[#D6E2ED] leading-relaxed">
              Collect breakthroughs from public RSS feeds, score novelty and practical impact on a 1–10 scale, preview responsive email digests, and download the complete Windows-ready Python project.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => onRunPipeline(demoMode ? 'demo' : 'live_rss')}
              disabled={isRunning}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-white text-[#0F2940] hover:bg-[#EBF1F6] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
              {isRunning ? 'Running...' : 'Run Discovery Cycle'}
            </button>
            <a
              href="/api/python-project/download"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-white/30 text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Download Python Zip
            </a>
          </div>
        </div>
      </div>

      {/* KPI Strip — flat hairline dividers, no card-in-card nesting */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0]">
        <MetricCell label="Total Subscribers" value={subscribers.length} note={`${activeVerified} active verified`} />
        <MetricCell label="Active Verified" value={activeVerified} note="Eligible for dispatch" />
        <MetricCell label="RSS Sources" value={enabledSources} note={`of ${sources.length} configured`} />
        <MetricCell label="Innovations Ranked" value={innovations.length} note="Deduplicated items" />
        <MetricCell label="Emails Logged" value={emailLogs.length} note="Simulated / sent" />
        <MetricCell
          label="Latest Status"
          valueText={latestRun ? latestRun.status.replace(/_/g, ' ') : 'Idle'}
          note={latestRun ? latestRun.startedAt.slice(0, 10) : 'No runs yet'}
        />
      </div>

      {/* Primary Two-Column Analytical View */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-[#0F172A]">Top Ranked Innovations</h2>
            <button
              onClick={() => onNavigate('explorer')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F3D5E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Explorer <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {topRecent.map((item) => (
              <button
                key={item.id}
                onClick={() => onSelectInnovation(item)}
                className="w-full text-left px-6 py-4 hover:bg-[#F8FAFC] transition-colors block cursor-pointer"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{getIndustryShortName(item.industrySlug)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.maturityStage}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.sourceName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.publishedAt.slice(0, 10)}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#0F172A] leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                      {item.summary}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-base font-semibold text-[#0F3D5E]">
                      {item.innovationScore.toFixed(1)}
                    </div>
                    <div className="text-[11px] text-[#64748B]">of 10</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
            <h2 className="text-base font-semibold text-[#0F172A] mb-4">Industry Coverage</h2>
            <div className="space-y-3.5">
              {sortedIndustries.map(([slug, count]) => (
                <div key={slug} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#334155] truncate pr-2">{getIndustryShortName(slug)}</span>
                    <span className="font-mono tabular-nums text-[#64748B] shrink-0">{count}</span>
                  </div>
                  <div className="h-2 bg-[#EEF2F6] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#0F3D5E] rounded-sm"
                      style={{ width: `${Math.round((count / maxCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-[#0F172A]">Recent Pipeline Log</h2>
              <span className="text-xs font-mono text-[#64748B]">{demoMode ? 'Demo mode' : 'Live RSS'}</span>
            </div>
            {latestRun ? (
              <div className="space-y-2 text-xs text-[#475569]">
                <p className="leading-relaxed">{latestRun.summary}</p>
                <div className="pt-2 border-t border-[#F1F5F9] grid grid-cols-3 gap-2 font-mono tabular-nums text-[#0F172A]">
                  <div>
                    <div className="text-[#64748B] font-sans text-[11px]">Fetched</div>
                    <div>{latestRun.articlesFetched}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B] font-sans text-[11px]">Added</div>
                    <div>{latestRun.innovationsAdded}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B] font-sans text-[11px]">Skipped</div>
                    <div>{latestRun.duplicatesSkipped}</div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">Run a discovery cycle to record execution details.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCell({
  label,
  value,
  valueText,
  note,
}: {
  label: string;
  value?: number;
  valueText?: string;
  note: string;
}) {
  return (
    <div className="p-4 lg:p-5">
      <div className="text-xs text-[#64748B] mb-1 truncate">{label}</div>
      <div className="text-xl font-semibold text-[#0F172A] font-mono tabular-nums capitalize truncate">
        {valueText ?? value}
      </div>
      <div className="text-[11px] text-[#64748B] mt-0.5 truncate">{note}</div>
    </div>
  );
}
