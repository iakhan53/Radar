import { useMemo, useState } from 'react';
import { Copy, Download, Monitor, Send, Smartphone } from 'lucide-react';
import { INDUSTRIES } from '../data/seedData';
import { EmailLog, Innovation, NewsletterDraft, Subscriber } from '../types';
import { buildResponsiveNewsletterHtml, getIndustryName, isValidEmail } from '../utils/intelligence';

interface NewsletterViewProps {
  innovations: Innovation[];
  subscribers: Subscriber[];
  emailLogs: EmailLog[];
  minScore: number;
  topCount: number;
  onRecordNewsletterAndDispatch: (
    draft: NewsletterDraft,
    mode: 'test' | 'broadcast',
    testEmail?: string
  ) => { ok: boolean; message: string };
}

export function NewsletterView({
  innovations,
  subscribers,
  emailLogs,
  minScore,
  topCount,
  onRecordNewsletterAndDispatch,
}: NewsletterViewProps) {
  const [scope, setScope] = useState('all');
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [testEmail, setTestEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedInnovations = useMemo(() => {
    return innovations
      .filter((item) => (scope === 'all' ? true : item.industrySlug === scope))
      .filter((item) => item.innovationScore >= Math.min(minScore, 7.0))
      .sort((a, b) => b.innovationScore - a.innovationScore)
      .slice(0, topCount);
  }, [innovations, scope, minScore, topCount]);

  const scopeLabel = scope === 'all' ? 'All Supported Industries' : getIndustryName(scope);
  const issueDate = new Date().toISOString().slice(0, 10);

  const draft: NewsletterDraft = useMemo(() => {
    const uniqueSectors = new Set(selectedInnovations.map((i) => i.industrySlug)).size;
    const executiveSummary =
      selectedInnovations.length > 0
        ? `This edition highlights ${selectedInnovations.length} vetted innovations across ${uniqueSectors} industry sector${uniqueSectors === 1 ? '' : 's'}, ranked transparently on novelty, technical significance, industry impact, practical applicability, and recency.`
        : 'No innovations currently meet the selected industry filter and score threshold. Run a discovery cycle or widen your scope.';
    const closingTrends =
      'Across monitored engineering feeds, lower-carbon structural materials, edge-executed autonomy, and resource-efficient storage systems continue to progress from lab benchmarks into pilot deployments.';
    const title = `InnovateRadar AI Briefing (${scopeLabel}) — ${issueDate}`;
    const htmlContent = buildResponsiveNewsletterHtml({
      title,
      scopeLabel,
      executiveSummary,
      closingTrends,
      innovations: selectedInnovations,
      issueDate,
    });
    return {
      id: `nl-${Date.now()}`,
      title,
      industryScope: scope,
      executiveSummary,
      closingTrends,
      htmlContent,
      innovationCount: selectedInnovations.length,
      generatedAt: new Date().toISOString(),
    };
  }, [selectedInnovations, scope, scopeLabel, issueDate]);

  const eligibleRecipients = useMemo(() => {
    return subscribers.filter((sub) => {
      if (sub.status !== 'active' || !sub.verified) return false;
      if (scope === 'all') return true;
      return sub.selectedIndustries.includes(scope);
    });
  }, [subscribers, scope]);

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(draft.htmlContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMessage({ type: 'err', text: 'Clipboard copy is blocked by browser permissions.' });
    }
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([draft.htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `innovateradar-newsletter-${scope}-${issueDate}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTestSend = () => {
    if (!isValidEmail(testEmail)) {
      setStatusMessage({ type: 'err', text: 'Enter a valid email address for the test send.' });
      return;
    }
    const res = onRecordNewsletterAndDispatch(draft, 'test', testEmail.trim().toLowerCase());
    setStatusMessage({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleBroadcast = () => {
    const res = onRecordNewsletterAndDispatch(draft, 'broadcast');
    setStatusMessage({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4">
            <label htmlFor="nl-scope" className="block text-xs font-medium text-[#475569] mb-1.5">
              Newsletter edition scope
            </label>
            <select
              id="nl-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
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
          <div className="lg:col-span-4">
            <label htmlFor="nl-test-email" className="block text-xs font-medium text-[#475569] mb-1.5">
              Test recipient (simulated in preview)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="nl-test-email"
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="editor@organization.org"
                className="flex-1 min-w-0 px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
              />
              <button
                onClick={handleTestSend}
                className="px-3.5 py-2 text-xs font-medium rounded-md border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Send Test
              </button>
            </div>
          </div>
          <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-2">
            <button
              onClick={handleCopyHtml}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied' : 'Copy HTML'}
            </button>
            <button
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export .html
            </button>
            <button
              onClick={handleBroadcast}
              disabled={selectedInnovations.length === 0 || eligibleRecipients.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#0F3D5E] text-white hover:bg-[#0B2D46] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Queue Dispatch ({eligibleRecipients.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F1F5F9]">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md">
            <button
              onClick={() => setPreviewMode('desktop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                previewMode === 'desktop' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" /> Desktop
            </button>
            <button
              onClick={() => setPreviewMode('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                previewMode === 'mobile' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> Mobile
            </button>
          </div>
          <div className="text-xs text-[#64748B]">
            {selectedInnovations.length} items included · Safe mode active (live SMTP runs from Python with your Gmail App Password)
          </div>
        </div>

        {statusMessage && (
          <p
            className={`text-xs font-medium ${
              statusMessage.type === 'ok' ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {statusMessage.text}
          </p>
        )}
      </div>

      {/* Responsive Sandboxed Preview */}
      <div className="bg-[#EEF2F6] border border-[#E2E8F0] rounded-lg p-4 md:p-6 flex justify-center">
        <iframe
          title="InnovateRadar AI Newsletter HTML Preview"
          sandbox=""
          srcDoc={draft.htmlContent}
          className={`bg-white rounded border border-[#CBD5E1] transition-all ${
            previewMode === 'mobile' ? 'w-[375px] h-[640px]' : 'w-full max-w-[720px] h-[680px]'
          }`}
        />
      </div>

      {/* Delivery History */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0]">
          <h2 className="text-base font-semibold text-[#0F172A]">Delivery History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                <th className="py-3 px-5">Recipient</th>
                <th className="py-3 px-4">Newsletter Issue</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {emailLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 px-5 text-center text-xs text-[#64748B]">
                    No delivery records yet.
                  </td>
                </tr>
              ) : (
                emailLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-5 font-mono text-xs text-[#0F172A]">{log.recipientEmail}</td>
                    <td className="py-3 px-4 text-xs text-[#475569]">{log.newsletterTitle}</td>
                    <td className="py-3 px-4 text-xs capitalize">
                      <span
                        className={
                          log.status === 'sent'
                            ? 'text-[#15803D] font-medium'
                            : log.status === 'failed'
                            ? 'text-[#B91C1C] font-medium'
                            : 'text-[#475569]'
                        }
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-xs text-[#64748B]">
                      {log.sentAt.replace('T', ' ').slice(0, 16)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
