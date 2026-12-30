import React, { useState } from 'react';
import { ExternalLink, Plus, RefreshCw } from 'lucide-react';
import { INDUSTRIES } from '../data/seedData';
import { FeedSource } from '../types';
import { getIndustryShortName, isSafeHttpUrl } from '../utils/intelligence';

interface SourcesViewProps {
  sources: FeedSource[];
  testingSourceId: string | null;
  onAddSource: (name: string, url: string, industrySlug: string) => { ok: boolean; message: string };
  onToggleSource: (id: string) => void;
  onTestFetchSource: (source: FeedSource) => void;
}

export function SourcesView({
  sources,
  testingSourceId,
  onAddSource,
  onToggleSource,
  onTestFetchSource,
}: SourcesViewProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [industrySlug, setIndustrySlug] = useState('ai-robotics');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFeedback({ type: 'err', text: 'Enter a descriptive source name.' });
      return;
    }
    if (!isSafeHttpUrl(url)) {
      setFeedback({ type: 'err', text: 'Enter a valid http:// or https:// RSS feed URL.' });
      return;
    }
    const res = onAddSource(name.trim(), url.trim(), industrySlug);
    if (res.ok) {
      setName('');
      setUrl('');
      setFeedback({ type: 'ok', text: res.message });
    } else {
      setFeedback({ type: 'err', text: res.message });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <h2 className="text-base font-semibold text-[#0F172A] mb-1">Add RSS Feed Source</h2>
        <p className="text-xs text-[#64748B] mb-4">
          RSS feeds are checked server-side with timeout limits and public-address validation.
        </p>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3">
            <label htmlFor="src-name" className="block text-xs font-medium text-[#475569] mb-1.5">
              Source Name
            </label>
            <input
              id="src-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., IEEE Robotics"
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
            />
          </div>
          <div className="md:col-span-5">
            <label htmlFor="src-url" className="block text-xs font-medium text-[#475569] mb-1.5">
              Feed URL
            </label>
            <input
              id="src-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.org/rss.xml"
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="src-ind" className="block text-xs font-medium text-[#475569] mb-1.5">
              Industry
            </label>
            <select
              id="src-ind"
              value={industrySlug}
              onChange={(e) => setIndustrySlug(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
            >
              {INDUSTRIES.map((ind) => (
                <option key={ind.slug} value={ind.slug}>
                  {ind.shortName}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md bg-[#0F3D5E] text-white hover:bg-[#0B2D46] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Feed
            </button>
          </div>
        </form>
        {feedback && (
          <p className={`mt-3 text-xs font-medium ${feedback.type === 'ok' ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
            {feedback.text}
          </p>
        )}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0F172A]">Configured Discovery Sources</h2>
          <span className="text-xs font-mono tabular-nums text-[#64748B]">
            {sources.filter((s) => s.enabled).length} enabled of {sources.length}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                <th className="py-3 px-5">Source</th>
                <th className="py-3 px-4">Industry</th>
                <th className="py-3 px-4">Fetch Status</th>
                <th className="py-3 px-4 text-right">Items</th>
                <th className="py-3 px-5 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {sources.map((src) => (
                <tr key={src.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 px-5">
                    <div className="font-medium text-[#0F172A] flex items-center gap-1.5">
                      <span>{src.name}</span>
                      {isSafeHttpUrl(src.url) && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${src.name}`}
                          className="text-[#64748B] hover:text-[#0F3D5E]"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[#64748B] truncate max-w-sm">
                      {src.sourceType.toUpperCase()} · {src.url}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#475569]">
                    {getIndustryShortName(src.industrySlug)}
                  </td>
                  <td className="py-3 px-4 text-xs max-w-xs">
                    {src.lastError ? (
                      <span className="text-[#B91C1C]">{src.lastError}</span>
                    ) : src.lastFetchedAt ? (
                      <span className="text-[#15803D]">
                        Fetched {src.lastFetchedAt.replace('T', ' ').slice(0, 16)}
                      </span>
                    ) : (
                      <span className="text-[#64748B]">Not yet tested</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                    {src.articlesFound}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {src.sourceType === 'rss' && (
                        <button
                          onClick={() => onTestFetchSource(src)}
                          disabled={testingSourceId === src.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-[#CBD5E1] text-[#0F3D5E] hover:bg-[#F0F5F9] disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${testingSourceId === src.id ? 'animate-spin' : ''}`} />
                          Fetch
                        </button>
                      )}
                      <button
                        onClick={() => onToggleSource(src.id)}
                        className="px-2.5 py-1 text-xs font-medium rounded border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        {src.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
