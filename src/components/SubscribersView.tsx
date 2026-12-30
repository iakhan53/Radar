import React, { useState } from 'react';
import { Check, Trash2, UserPlus } from 'lucide-react';
import { INDUSTRIES } from '../data/seedData';
import { Subscriber, SubscriberStatus } from '../types';
import { getIndustryShortName, isValidEmail } from '../utils/intelligence';

interface SubscribersViewProps {
  subscribers: Subscriber[];
  onAddSubscriber: (name: string, email: string, industries: string[]) => { ok: boolean; message: string };
  onVerifySubscriber: (id: string) => void;
  onUpdateStatus: (id: string, status: SubscriberStatus) => void;
  onDeleteSubscriber: (id: string) => void;
}

export function SubscribersView({
  subscribers,
  onAddSubscriber,
  onVerifySubscriber,
  onUpdateStatus,
  onDeleteSubscriber,
}: SubscribersViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [selectedIndustries, setSelectedIndustries] = useState<string[]>([
    'ai-robotics',
    'energy-renewables',
  ]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const toggleIndustry = (slug: string) => {
    setSelectedIndustries((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFeedback({ type: 'err', text: 'Please enter the subscriber name.' });
      return;
    }
    if (!isValidEmail(email)) {
      setFeedback({ type: 'err', text: 'Please enter a valid email address.' });
      return;
    }
    if (selectedIndustries.length === 0) {
      setFeedback({ type: 'err', text: 'Select at least one industry preference.' });
      return;
    }
    const res = onAddSubscriber(name.trim(), email.trim().toLowerCase(), selectedIndustries);
    if (res.ok) {
      setName('');
      setEmail('');
      setFeedback({ type: 'ok', text: res.message });
    } else {
      setFeedback({ type: 'err', text: res.message });
    }
  };

  const eligibleCount = subscribers.filter((s) => s.status === 'active' && s.verified).length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Public Subscription Form</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              New subscribers enter as Pending until double opt-in email verification is confirmed.
            </p>
          </div>
          <div className="text-xs text-[#64748B] font-mono tabular-nums">
            {eligibleCount} verified active / {subscribers.length} total
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sub-name" className="block text-xs font-medium text-[#475569] mb-1.5">
                Full Name
              </label>
              <input
                id="sub-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Jordan Patel"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
              />
            </div>
            <div>
              <label htmlFor="sub-email" className="block text-xs font-medium text-[#475569] mb-1.5">
                Email Address
              </label>
              <input
                id="sub-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@organization.org"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/25 focus:border-[#0F3D5E]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#475569] mb-2">
              Industry Preferences
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {INDUSTRIES.map((ind) => {
                const checked = selectedIndustries.includes(ind.slug);
                return (
                  <label
                    key={ind.slug}
                    className={`flex items-center gap-2 px-3 py-2 rounded-md border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#0F3D5E] bg-[#F0F5F9] text-[#0F172A]'
                        : 'border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIndustry(ind.slug)}
                      className="accent-[#0F3D5E]"
                    />
                    <span className="truncate">{ind.shortName}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div>
              {feedback && (
                <p
                  className={`text-xs font-medium ${
                    feedback.type === 'ok' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {feedback.text}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-[#0F3D5E] text-white hover:bg-[#0B2D46] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Subscriber
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0]">
          <h2 className="text-base font-semibold text-[#0F172A]">Admin Subscriber Directory</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                <th className="py-3 px-5">Subscriber</th>
                <th className="py-3 px-4">Preferences</th>
                <th className="py-3 px-4">Joined</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {subscribers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-5 text-center text-xs text-[#64748B]">
                    No subscribers yet. Use the form above to add one.
                  </td>
                </tr>
              ) : (
                subscribers.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-5">
                      <div className="font-medium text-[#0F172A]">{sub.name}</div>
                      <div className="text-xs text-[#64748B] font-mono">{sub.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569] max-w-xs">
                      {sub.selectedIndustries.map(getIndustryShortName).join(' · ')}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                      {sub.subscriptionDate.slice(0, 10)}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          sub.status === 'active' && sub.verified
                            ? 'text-[#15803D] font-medium'
                            : sub.status === 'pending'
                            ? 'text-[#B45309] font-medium'
                            : 'text-[#64748B]'
                        }
                      >
                        {sub.status.charAt(0).toUpperCase() + sub.status.slice(1)} ·{' '}
                        {sub.verified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {!sub.verified && (
                          <button
                            onClick={() => onVerifySubscriber(sub.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F3D5E] border border-[#CBD5E1] rounded hover:bg-[#F0F5F9] cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Verify
                          </button>
                        )}
                        {sub.verified && sub.status !== 'active' && (
                          <button
                            onClick={() => onUpdateStatus(sub.id, 'active')}
                            className="px-2.5 py-1 text-xs font-medium text-[#15803D] border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            Activate
                          </button>
                        )}
                        {sub.status === 'active' && (
                          <button
                            onClick={() => onUpdateStatus(sub.id, 'inactive')}
                            className="px-2.5 py-1 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            Pause
                          </button>
                        )}
                        <button
                          onClick={() => onDeleteSubscriber(sub.id)}
                          aria-label={`Delete ${sub.name}`}
                          className="p-1.5 text-[#64748B] hover:text-[#B91C1C] rounded hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
