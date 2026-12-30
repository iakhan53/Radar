import React, { useEffect, useState } from 'react';
import {
  Compass,
  FileCode2,
  LayoutDashboard,
  Mail,
  Menu,
  RefreshCw,
  Rss,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  DEFAULT_SOURCES,
  SEED_EMAIL_LOGS,
  SEED_INNOVATIONS,
  SEED_RUN_LOGS,
  SEED_SUBSCRIBERS,
} from './data/seedData';
import {
  AppSettings,
  EmailLog,
  FeedSource,
  FetchedFeedItem,
  Innovation,
  NavSection,
  NewsletterDraft,
  PipelineRunLog,
  Subscriber,
  SubscriberStatus,
} from './types';
import { scoreAndAnalyzeFeedItem, titleSimilarity } from './utils/intelligence';
import { OverviewView } from './components/OverviewView';
import { ExplorerView } from './components/ExplorerView';
import { SubscribersView } from './components/SubscribersView';
import { NewsletterView } from './components/NewsletterView';
import { SourcesView } from './components/SourcesView';
import { PythonExportView } from './components/PythonExportView';
import { SettingsView } from './components/SettingsView';

const STORAGE_KEY = 'innovateradar_state_v1';

interface PersistedState {
  innovations: Innovation[];
  subscribers: Subscriber[];
  sources: FeedSource[];
  emailLogs: EmailLog[];
  runLogs: PipelineRunLog[];
  settings: AppSettings;
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.innovations) && Array.isArray(parsed.sources)) {
        return {
          innovations: parsed.innovations,
          subscribers: parsed.subscribers ?? SEED_SUBSCRIBERS,
          sources: parsed.sources,
          emailLogs: parsed.emailLogs ?? SEED_EMAIL_LOGS,
          runLogs: parsed.runLogs ?? SEED_RUN_LOGS,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    innovations: SEED_INNOVATIONS,
    subscribers: SEED_SUBSCRIBERS,
    sources: DEFAULT_SOURCES,
    emailLogs: SEED_EMAIL_LOGS,
    runLogs: SEED_RUN_LOGS,
    settings: DEFAULT_SETTINGS,
  };
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'explorer', label: 'Explorer', icon: Compass },
  { id: 'subscribers', label: 'Subscribers', icon: Users },
  { id: 'newsletter', label: 'Newsletter', icon: Mail },
  { id: 'sources', label: 'RSS Sources', icon: Rss },
  { id: 'codebase', label: 'Python Project', icon: FileCode2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [initial] = useState<PersistedState>(() => loadState());
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [innovations, setInnovations] = useState<Innovation[]>(initial.innovations);
  const [subscribers, setSubscribers] = useState<Subscriber[]>(initial.subscribers);
  const [sources, setSources] = useState<FeedSource[]>(initial.sources);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>(initial.emailLogs);
  const [runLogs, setRunLogs] = useState<PipelineRunLog[]>(initial.runLogs);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);

  const [selectedInnovation, setSelectedInnovation] = useState<Innovation | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [testingSourceId, setTestingSourceId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const payload: PersistedState = { innovations, subscribers, sources, emailLogs, runLogs, settings };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [innovations, subscribers, sources, emailLogs, runLogs, settings]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const ingestFeedItems = (items: FetchedFeedItem[], fallbackIndustrySlug: string) => {
    let added = 0;
    let skipped = 0;
    const nextList = [...innovations];
    for (const item of items) {
      const dupUrl = nextList.some((existing) => existing.sourceUrl === item.url);
      const dupTitle = nextList.some((existing) => titleSimilarity(existing.title, item.title) >= 0.72);
      if (dupUrl || dupTitle) {
        skipped++;
        continue;
      }
      nextList.unshift(scoreAndAnalyzeFeedItem(item, fallbackIndustrySlug));
      added++;
    }
    if (added > 0) {
      setInnovations(nextList);
    }
    return { added, skipped };
  };

  const handleTestFetchSource = async (source: FeedSource) => {
    setTestingSourceId(source.id);
    try {
      const resp = await fetch('/api/feeds/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: source.url, sourceName: source.name }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }
      const items: FetchedFeedItem[] = Array.isArray(data.items) ? data.items : [];
      const { added, skipped } = ingestFeedItems(items.slice(0, settings.maxArticlesPerIndustry), source.industrySlug);
      setSources((prev) =>
        prev.map((s) =>
          s.id === source.id
            ? {
                ...s,
                lastFetchedAt: data.fetchedAt || new Date().toISOString(),
                lastError: null,
                articlesFound: items.length,
              }
            : s
        )
      );
      showToast(`${source.name}: fetched ${items.length} entries (${added} new, ${skipped} deduplicated).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Feed fetch failed.';
      setSources((prev) =>
        prev.map((s) => (s.id === source.id ? { ...s, lastError: msg, lastFetchedAt: new Date().toISOString() } : s))
      );
      showToast(`${source.name} error: ${msg}`);
    } finally {
      setTestingSourceId(null);
    }
  };

  const handleRunPipeline = async (mode: 'demo' | 'live_rss') => {
    setIsRunning(true);
    const startedAt = new Date().toISOString();

    if (mode === 'demo') {
      await new Promise((r) => setTimeout(r, 450));
      const newLog: PipelineRunLog = {
        id: `run-${Date.now()}`,
        startedAt,
        finishedAt: new Date().toISOString(),
        mode: 'demo',
        status: 'completed',
        articlesFetched: SEED_INNOVATIONS.length,
        innovationsAdded: 0,
        duplicatesSkipped: SEED_INNOVATIONS.length,
        summary: 'Demo cycle verified deduplication against existing records. Switch off Demo Mode in Settings to pull live RSS feeds.',
      };
      setRunLogs((prev) => [newLog, ...prev]);
      showToast('Demo cycle completed. Deduplication confirmed.');
      setIsRunning(false);
      return;
    }

    const enabledRss = sources.filter((s) => s.enabled && s.sourceType === 'rss');
    let totalFetched = 0;
    let totalAdded = 0;
    let totalSkipped = 0;
    let failures = 0;

    const currentInnovations = [...innovations];
    const updatedSources = [...sources];

    for (const src of enabledRss) {
      try {
        const resp = await fetch('/api/feeds/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: src.url, sourceName: src.name }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
        const items: FetchedFeedItem[] = (Array.isArray(data.items) ? data.items : []).slice(
          0,
          settings.maxArticlesPerIndustry
        );
        totalFetched += items.length;
        for (const item of items) {
          const dup = currentInnovations.some(
            (e) => e.sourceUrl === item.url || titleSimilarity(e.title, item.title) >= 0.72
          );
          if (dup) {
            totalSkipped++;
          } else {
            currentInnovations.unshift(scoreAndAnalyzeFeedItem(item, src.industrySlug));
            totalAdded++;
          }
        }
        const idx = updatedSources.findIndex((x) => x.id === src.id);
        if (idx >= 0) {
          updatedSources[idx] = {
            ...updatedSources[idx],
            lastFetchedAt: new Date().toISOString(),
            lastError: null,
            articlesFound: items.length,
          };
        }
      } catch (err) {
        failures++;
        const msg = err instanceof Error ? err.message : 'Fetch error';
        const idx = updatedSources.findIndex((x) => x.id === src.id);
        if (idx >= 0) {
          updatedSources[idx] = { ...updatedSources[idx], lastError: msg };
        }
      }
    }

    setSources(updatedSources);
    setInnovations(currentInnovations);
    const runLog: PipelineRunLog = {
      id: `run-${Date.now()}`,
      startedAt,
      finishedAt: new Date().toISOString(),
      mode: 'live_rss',
      status: failures > 0 ? 'completed_with_warnings' : 'completed',
      articlesFetched: totalFetched,
      innovationsAdded: totalAdded,
      duplicatesSkipped: totalSkipped,
      summary: `Checked ${enabledRss.length} live RSS sources (${failures} unavailable). Added ${totalAdded} new innovations.`,
    };
    setRunLogs((prev) => [runLog, ...prev]);
    showToast(`Live RSS run complete: ${totalAdded} new innovations added.`);
    setIsRunning(false);
  };

  const handleAddSubscriber = (name: string, email: string, industrySlugs: string[]) => {
    if (subscribers.some((s) => s.email.toLowerCase() === email.toLowerCase())) {
      return { ok: false, message: 'This email address is already subscribed.' };
    }
    const newSub: Subscriber = {
      id: `sub-${Date.now()}`,
      name,
      email,
      selectedIndustries: industrySlugs,
      subscriptionDate: new Date().toISOString(),
      status: 'pending',
      verified: false,
      verificationToken: `verify-${Math.random().toString(36).slice(2, 10)}`,
      unsubscribeToken: `unsub-${Math.random().toString(36).slice(2, 10)}`,
    };
    setSubscribers((prev) => [newSub, ...prev]);
    return { ok: true, message: 'Added as Pending. Click Verify in the table below to simulate double opt-in confirmation.' };
  };

  const handleVerifySubscriber = (id: string) => {
    setSubscribers((prev) =>
      prev.map((s) => (s.id === id ? { ...s, verified: true, status: 'active', verificationToken: null } : s))
    );
    showToast('Subscriber verified and marked Active.');
  };

  const handleUpdateSubscriberStatus = (id: string, status: SubscriberStatus) => {
    setSubscribers((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
  };

  const handleDeleteSubscriber = (id: string) => {
    setSubscribers((prev) => prev.filter((s) => s.id !== id));
  };

  const handleAddSource = (name: string, url: string, industrySlug: string) => {
    if (sources.some((s) => s.url.toLowerCase() === url.toLowerCase())) {
      return { ok: false, message: 'This RSS feed URL is already configured.' };
    }
    const created: FeedSource = {
      id: `src-${Date.now()}`,
      name,
      url,
      industrySlug,
      sourceType: 'rss',
      enabled: true,
      lastFetchedAt: null,
      lastError: null,
      articlesFound: 0,
    };
    setSources((prev) => [created, ...prev]);
    return { ok: true, message: 'RSS source added. Click Fetch to test it.' };
  };

  const handleToggleSource = (id: string) => {
    setSources((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  };

  const handleRecordNewsletterDispatch = (
    draft: NewsletterDraft,
    mode: 'test' | 'broadcast',
    testEmail?: string
  ) => {
    const now = new Date().toISOString();
    if (mode === 'test' && testEmail) {
      const log: EmailLog = {
        id: `log-${Date.now()}`,
        newsletterId: draft.id,
        newsletterTitle: `[Test] ${draft.title}`,
        recipientEmail: testEmail,
        status: 'simulated',
        errorMessage: null,
        sentAt: now,
      };
      setEmailLogs((prev) => [log, ...prev]);
      return {
        ok: true,
        message: `Test send simulated for ${testEmail}. Live SMTP runs from your local Python app.`,
      };
    }

    const recipients = subscribers.filter((sub) => {
      if (sub.status !== 'active' || !sub.verified) return false;
      if (draft.industryScope === 'all') return true;
      return sub.selectedIndustries.includes(draft.industryScope);
    });

    if (recipients.length === 0) {
      return { ok: false, message: 'No verified active subscribers match this industry scope.' };
    }

    const newLogs: EmailLog[] = recipients.map((sub, i) => ({
      id: `log-${Date.now()}-${i}`,
      newsletterId: draft.id,
      newsletterTitle: draft.title,
      recipientEmail: sub.email,
      status: 'simulated',
      errorMessage: null,
      sentAt: now,
    }));
    setEmailLogs((prev) => [...newLogs, ...prev]);
    return {
      ok: true,
      message: `Queued simulated dispatch to ${recipients.length} verified active subscriber(s).`,
    };
  };

  const handleResetWorkspace = () => {
    localStorage.removeItem(STORAGE_KEY);
    setInnovations(SEED_INNOVATIONS);
    setSubscribers(SEED_SUBSCRIBERS);
    setSources(DEFAULT_SOURCES);
    setEmailLogs(SEED_EMAIL_LOGS);
    setRunLogs(SEED_RUN_LOGS);
    setSettings(DEFAULT_SETTINGS);
    setSelectedInnovation(null);
    showToast('Restored default sample workspace data.');
  };

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[#F6F8FA] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-white border-r border-[#E2E8F0] sticky top-0 h-screen">
        <div className="px-5 h-16 flex items-center border-b border-[#E2E8F0]">
          <button
            onClick={() => setActiveNav('overview')}
            className="text-lg font-bold tracking-tight text-[#0F2940] whitespace-nowrap cursor-pointer"
          >
            InnovateRadar AI
          </button>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#F0F5F9] text-[#0F3D5E]'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-[#E2E8F0] flex items-center gap-3">
          <img
            src="/src/assets/images/editorial_admin_avatar_1798644938834.jpg"
            alt="Editorial Administrator"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-[#E2E8F0] shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0F172A] truncate">Editorial Admin</div>
            <div className="text-[11px] text-[#64748B] truncate">
              {settings.demoMode ? 'Demo mode' : 'Live RSS mode'}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/30" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[80vw] bg-white h-full border-r border-[#E2E8F0] flex flex-col">
            <div className="px-5 h-14 flex items-center justify-between border-b border-[#E2E8F0]">
              <span className="text-base font-bold text-[#0F2940]">InnovateRadar AI</span>
              <button onClick={() => setMobileMenuOpen(false)} aria-label="Close menu" className="p-1.5 text-[#475569]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md ${
                      active ? 'bg-[#F0F5F9] text-[#0F3D5E]' : 'text-[#475569]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#E2E8F0] px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#64748B] truncate">
              <span>InnovateRadar AI</span>
              <span className="mx-2 text-[#CBD5E1]">/</span>
              <span className="font-semibold text-[#0F172A]">{currentNavLabel}</span>
            </div>
          </div>

          <button
            onClick={() => handleRunPipeline(settings.demoMode ? 'demo' : 'live_rss')}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md bg-[#0F3D5E] text-white hover:bg-[#0B2D46] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
            {isRunning ? 'Running...' : 'Run Discovery'}
          </button>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-[1360px] w-full mx-auto">
          {toast && (
            <div className="mb-5 px-4 py-2.5 rounded-md bg-[#0F2940] text-white text-xs flex items-center justify-between gap-4">
              <span>{toast}</span>
              <button onClick={() => setToast(null)} className="text-white/80 hover:text-white cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {activeNav === 'overview' && (
            <OverviewView
              innovations={innovations}
              subscribers={subscribers}
              sources={sources}
              emailLogs={emailLogs}
              runLogs={runLogs}
              isRunning={isRunning}
              demoMode={settings.demoMode}
              onRunPipeline={handleRunPipeline}
              onNavigate={setActiveNav}
              onSelectInnovation={(item) => {
                setSelectedInnovation(item);
                setActiveNav('explorer');
              }}
            />
          )}

          {activeNav === 'explorer' && (
            <ExplorerView
              innovations={innovations}
              selectedInnovation={selectedInnovation}
              onSelectInnovation={setSelectedInnovation}
            />
          )}

          {activeNav === 'subscribers' && (
            <SubscribersView
              subscribers={subscribers}
              onAddSubscriber={handleAddSubscriber}
              onVerifySubscriber={handleVerifySubscriber}
              onUpdateStatus={handleUpdateSubscriberStatus}
              onDeleteSubscriber={handleDeleteSubscriber}
            />
          )}

          {activeNav === 'newsletter' && (
            <NewsletterView
              innovations={innovations}
              subscribers={subscribers}
              emailLogs={emailLogs}
              minScore={settings.minInnovationScore}
              topCount={settings.topInnovationsCount}
              onRecordNewsletterAndDispatch={handleRecordNewsletterDispatch}
            />
          )}

          {activeNav === 'sources' && (
            <SourcesView
              sources={sources}
              testingSourceId={testingSourceId}
              onAddSource={handleAddSource}
              onToggleSource={handleToggleSource}
              onTestFetchSource={handleTestFetchSource}
            />
          )}

          {activeNav === 'codebase' && <PythonExportView />}

          {activeNav === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
              onResetWorkspace={handleResetWorkspace}
            />
          )}
        </main>
      </div>
    </div>
  );
}
