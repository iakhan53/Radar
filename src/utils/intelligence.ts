import { INDUSTRIES } from '../data/seedData';
import { FetchedFeedItem, Innovation, MaturityStage, ScoreBreakdown } from '../types';

const STOP_WORDS = new Set(['the', 'a', 'an', 'of', 'for', 'and', 'to', 'in', 'on', 'with', 'by', 'new', 'is', 'at']);

const INDUSTRY_KEYWORDS: Record<string, string[]> = {
  'energy-renewables': ['battery', 'solar', 'sodium', 'lithium', 'grid', 'hydrogen', 'wind', 'fusion', 'energy', 'power'],
  'agriculture-agritech': ['crop', 'farm', 'soil', 'herbicide', 'agri', 'irrigation', 'fao', 'livestock', 'seed', 'harvest'],
  'civil-construction': ['concrete', 'bridge', 'cement', 'geopolymer', 'construction', 'building', 'structural', 'highway'],
  'healthcare-tech': ['clinical', 'prosthetic', 'patient', 'medical', 'diagnostic', 'emg', 'biomed', 'drug', 'hospital', 'health'],
  'ai-robotics': ['robot', 'neural', 'transformer', 'autonomous', 'llm', 'vision', 'actuator', 'drone', 'ai', 'agent', 'model'],
  'electrical-electronics': ['chip', 'semiconductor', 'transistor', 'circuit', 'sensor', 'pcb', 'voltage', 'photonic', 'silicon'],
  'mechanical-manufacturing': ['3d print', 'additive', 'cnc', 'alloy', 'manufacturing', 'turbine', 'gear', 'metrology', 'titanium'],
  'environmental-tech': ['carbon', 'emissions', 'recycl', 'water', 'desalination', 'plastic', 'climate', 'waste', 'methane'],
  'telecommunications': ['5g', '6g', 'antenna', 'fiber', 'satellite', 'spectrum', 'wireless', 'telecom', 'broadband'],
  'automotive-aerospace': ['ev ', 'aircraft', 'rocket', 'propulsion', 'vehicle', 'avionics', 'aerospace', 'braking', 'spacecraft'],
  'software-it': ['open-source', 'compiler', 'database', 'encryption', 'kernel', 'github', 'kubernetes', 'software', 'security', 'cloud'],
};

export function getIndustryName(slug: string): string {
  return INDUSTRIES.find((i) => i.slug === slug)?.name ?? 'Emerging Cross-Industry Technologies';
}

export function getIndustryShortName(slug: string): string {
  return INDUSTRIES.find((i) => i.slug === slug)?.shortName ?? 'Cross-Industry';
}

export function isValidEmail(email: string): boolean {
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email.trim());
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function titleSimilarity(a: string, b: string): number {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 1 && !STOP_WORDS.has(t))
    );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let hits = 0;
  for (const tok of setA) {
    if (setB.has(tok)) hits++;
  }
  const union = setA.size + setB.size - hits;
  return union ? hits / union : 0;
}

export function computeWeightedScore(s: ScoreBreakdown): number {
  const raw =
    s.novelty * 0.25 +
    s.significance * 0.25 +
    s.impact * 0.2 +
    s.applicability * 0.2 +
    s.recency * 0.1;
  return Math.round(Math.max(1, Math.min(10, raw)) * 10) / 10;
}

function clampScore(v: number): number {
  return Math.round(Math.max(1, Math.min(10, v)) * 10) / 10;
}

export function inferIndustrySlug(text: string, fallbackSlug: string): string {
  const lowered = text.toLowerCase();
  let bestSlug = fallbackSlug || 'emerging-other';
  let bestHits = 0;
  for (const [slug, words] of Object.entries(INDUSTRY_KEYWORDS)) {
    const hits = words.reduce((acc, w) => (lowered.includes(w) ? acc + 1 : acc), 0);
    if (hits > bestHits) {
      bestHits = hits;
      bestSlug = slug;
    }
  }
  return bestSlug;
}

export function inferMaturityStage(text: string): MaturityStage {
  const lowered = text.toLowerCase();
  if (/commercial|launched|generally available|shipping now|released/.test(lowered)) return 'commercial';
  if (/pilot|field trial|clinical trial|deployment trial/.test(lowered)) return 'pilot';
  if (/prototype|benchtop|demonstrated|proof of concept/.test(lowered)) return 'prototype';
  return 'research';
}

export function scoreAndAnalyzeFeedItem(
  item: FetchedFeedItem,
  fallbackIndustrySlug: string
): Innovation {
  const combined = `${item.title} ${item.content}`;
  const industrySlug = inferIndustrySlug(combined, fallbackIndustrySlug);
  const maturityStage = inferMaturityStage(combined);

  const lowered = combined.toLowerCase();
  const boostTerms = ['breakthrough', 'novel', 'first', 'pilot', 'efficiency', 'reduce', 'open-source', 'solid-state', 'autonomous', 'battery', 'quantum', 'robot'];
  const boost = Math.min(2.4, boostTerms.filter((t) => lowered.includes(t)).length * 0.45);

  const ageMs = Date.now() - Date.parse(item.publishedAt);
  const ageDays = Number.isNaN(ageMs) ? 3 : Math.max(0, ageMs / (1000 * 60 * 60 * 24));
  const recency = ageDays <= 1 ? 9.6 : ageDays <= 3 ? 9.0 : ageDays <= 7 ? 8.1 : ageDays <= 14 ? 7.2 : 6.0;

  const scores: ScoreBreakdown = {
    novelty: clampScore(6.4 + boost),
    significance: clampScore(6.6 + boost * 0.9),
    impact: clampScore(6.3 + boost * 0.85),
    applicability: clampScore(maturityStage === 'commercial' ? 8.4 : maturityStage === 'pilot' ? 7.6 : 6.4),
    recency: clampScore(recency),
  };

  const cleanSnippet = item.content.trim().slice(0, 380);
  const indName = getIndustryName(industrySlug);
  const summary =
    cleanSnippet.length > 40
      ? `${cleanSnippet} Categorized under ${indName} at the ${maturityStage} stage, this item was fetched directly from ${item.sourceName}. Verify technical benchmarks and availability via the original publication link.`
      : `Published by ${item.sourceName} on ${item.publishedAt.slice(0, 10)}, this item addresses developments in ${indName}. Open the linked source article to inspect full methodology and current readiness.`;

  return {
    id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: item.title,
    industrySlug,
    subcategory: 'Live RSS Discovery',
    summary,
    whatItIs: `${item.title} (${maturityStage}-stage report).`,
    problemSolved: 'Technical or operational constraint covered in the original publication.',
    howItWorks: cleanSnippet.slice(0, 200) || 'Refer to the original article for implementation specifics.',
    industryImpact: `Relevant to teams tracking ${indName} developments.`,
    applications: 'R&D monitoring, literature tracking, and technology scouting.',
    maturityStage,
    scores,
    innovationScore: computeWeightedScore(scores),
    sourceName: item.sourceName,
    sourceUrl: isSafeHttpUrl(item.url) ? item.url : '#',
    publishedAt: item.publishedAt,
    isDemoData: false,
  };
}

export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildResponsiveNewsletterHtml(params: {
  title: string;
  scopeLabel: string;
  executiveSummary: string;
  closingTrends: string;
  innovations: Innovation[];
  issueDate: string;
}): string {
  const grouped = new Map<string, Innovation[]>();
  for (const item of params.innovations) {
    const label = getIndustryName(item.industrySlug);
    const list = grouped.get(label) ?? [];
    list.push(item);
    grouped.set(label, list);
  }

  let sectionsHtml = '';
  for (const [industryName, items] of grouped.entries()) {
    sectionsHtml += `
      <h3 style="margin:24px 0 12px;font-size:13px;letter-spacing:0.4px;text-transform:uppercase;font-weight:700;color:#0f2940;border-bottom:1px solid #cbd5e1;padding-bottom:6px;">
        ${escapeHtml(industryName)}
      </h3>
    `;
    for (const item of items) {
      const safeHref = isSafeHttpUrl(item.sourceUrl) ? escapeHtml(item.sourceUrl) : '#';
      const stageLabel = item.maturityStage.charAt(0).toUpperCase() + item.maturityStage.slice(1);
      sectionsHtml += `
        <div style="margin-bottom:20px;padding-bottom:16px;border-bottom:1px solid #eef2f6;">
          <div style="font-size:12px;color:#64748b;margin-bottom:4px;font-family:monospace;">
            ${item.innovationScore.toFixed(1)}/10 &middot; ${escapeHtml(stageLabel)} &middot; ${escapeHtml(item.sourceName)} &middot; ${escapeHtml(item.publishedAt.slice(0, 10))}
          </div>
          <h4 style="margin:0 0 6px;font-size:16px;line-height:1.35;color:#0f172a;">
            ${escapeHtml(item.title)}
          </h4>
          <p style="margin:0 0 8px;font-size:13.5px;line-height:1.6;color:#334155;">
            ${escapeHtml(item.summary)}
          </p>
          <p style="margin:0 0 5px;font-size:12.5px;line-height:1.5;color:#475569;">
            <strong>Impact:</strong> ${escapeHtml(item.industryImpact)}
          </p>
          <p style="margin:0 0 10px;font-size:12.5px;line-height:1.5;color:#475569;">
            <strong>Applications:</strong> ${escapeHtml(item.applications)}
          </p>
          <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;font-size:12.5px;font-weight:600;color:#0f3d5e;text-decoration:underline;">
            Read Original Article &rarr;
          </a>
        </div>
      `;
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f6f9;padding:20px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellspacing="0" cellpadding="0" border="0" style="max-width:640px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;">
          <tr>
            <td style="background-color:#0f2940;padding:28px 28px;color:#ffffff;">
              <div style="font-size:11px;letter-spacing:1.1px;text-transform:uppercase;color:#93b4d0;margin-bottom:6px;">
                Multi-Industry Innovation Digest &middot; ${escapeHtml(params.issueDate)}
              </div>
              <h1 style="margin:0;font-size:23px;line-height:1.25;font-weight:700;color:#ffffff;">
                InnovateRadar AI
              </h1>
              <p style="margin:6px 0 0;font-size:13.5px;color:#cbd5e1;">
                ${escapeHtml(params.scopeLabel)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 28px 14px;border-bottom:1px solid #e2e8f0;">
              <h2 style="margin:0 0 8px;font-size:15px;font-weight:700;color:#0f172a;">Executive Summary</h2>
              <p style="margin:0;font-size:13.5px;line-height:1.6;color:#334155;">
                ${escapeHtml(params.executiveSummary)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 16px;">
              ${sectionsHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;">
              <h2 style="margin:0 0 6px;font-size:14px;font-weight:700;color:#0f172a;">Emerging Cross-Industry Trends</h2>
              <p style="margin:0;font-size:13px;line-height:1.55;color:#475569;">
                ${escapeHtml(params.closingTrends)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;font-size:11.5px;line-height:1.5;color:#64748b;text-align:center;">
              InnovateRadar AI &middot; Autonomous Research &amp; Engineering Digest<br />
              <a href="#unsubscribe" style="color:#0f3d5e;text-decoration:underline;">Unsubscribe</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
