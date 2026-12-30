export type NavSection =
  | 'overview'
  | 'explorer'
  | 'subscribers'
  | 'newsletter'
  | 'sources'
  | 'codebase'
  | 'settings';

export type MaturityStage = 'research' | 'prototype' | 'pilot' | 'commercial';

export type SubscriberStatus = 'active' | 'pending' | 'inactive' | 'unsubscribed';

export interface Industry {
  slug: string;
  name: string;
  shortName: string;
}

export interface FeedSource {
  id: string;
  name: string;
  url: string;
  industrySlug: string;
  sourceType: 'rss' | 'scrape';
  enabled: boolean;
  lastFetchedAt: string | null;
  lastError: string | null;
  articlesFound: number;
}

export interface ScoreBreakdown {
  novelty: number;
  significance: number;
  impact: number;
  applicability: number;
  recency: number;
}

export interface Innovation {
  id: string;
  title: string;
  industrySlug: string;
  subcategory: string;
  summary: string;
  whatItIs: string;
  problemSolved: string;
  howItWorks: string;
  industryImpact: string;
  applications: string;
  maturityStage: MaturityStage;
  scores: ScoreBreakdown;
  innovationScore: number;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
  isDemoData: boolean;
}

export interface Subscriber {
  id: string;
  name: string;
  email: string;
  selectedIndustries: string[];
  subscriptionDate: string;
  status: SubscriberStatus;
  verified: boolean;
  verificationToken: string | null;
  unsubscribeToken: string;
}

export interface NewsletterDraft {
  id: string;
  title: string;
  industryScope: string;
  executiveSummary: string;
  closingTrends: string;
  htmlContent: string;
  innovationCount: number;
  generatedAt: string;
}

export interface EmailLog {
  id: string;
  newsletterId: string;
  newsletterTitle: string;
  recipientEmail: string;
  status: 'simulated' | 'sent' | 'failed';
  errorMessage: string | null;
  sentAt: string;
}

export interface PipelineRunLog {
  id: string;
  startedAt: string;
  finishedAt: string;
  mode: 'demo' | 'live_rss';
  status: 'completed' | 'completed_with_warnings' | 'failed';
  articlesFetched: number;
  innovationsAdded: number;
  duplicatesSkipped: number;
  summary: string;
}

export interface AppSettings {
  frequency: 'daily' | 'weekly';
  scheduleTime: string;
  maxArticlesPerIndustry: number;
  minInnovationScore: number;
  topInnovationsCount: number;
  demoMode: boolean;
  ollamaModel: string;
  ollamaEndpoint: string;
  liveEmailEnabled: boolean;
}

export interface FetchedFeedItem {
  title: string;
  url: string;
  publishedAt: string;
  author: string;
  content: string;
  sourceName: string;
}
