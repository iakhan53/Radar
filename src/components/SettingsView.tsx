import { AppSettings } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetWorkspace: () => void;
}

export function SettingsView({ settings, onUpdateSettings, onResetWorkspace }: SettingsViewProps) {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Discovery &amp; Newsletter Preferences</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Changes apply immediately inside this browser dashboard and mirror the local <code className="font-mono">.env</code> configuration in the Python package.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="cfg-freq" className="block text-xs font-medium text-[#475569] mb-1.5">
              Newsletter Frequency
            </label>
            <select
              id="cfg-freq"
              value={settings.frequency}
              onChange={(e) => onUpdateSettings({ frequency: e.target.value as 'daily' | 'weekly' })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
            >
              <option value="daily">Daily digest</option>
              <option value="weekly">Weekly digest (Mondays)</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-time" className="block text-xs font-medium text-[#475569] mb-1.5">
              Scheduled Run Time
            </label>
            <input
              id="cfg-time"
              type="time"
              value={settings.scheduleTime}
              onChange={(e) => onUpdateSettings({ scheduleTime: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md font-mono"
            />
          </div>

          <div>
            <label htmlFor="cfg-max-ind" className="block text-xs font-medium text-[#475569] mb-1.5">
              Max Articles Per Industry
            </label>
            <input
              id="cfg-max-ind"
              type="number"
              min={1}
              max={20}
              value={settings.maxArticlesPerIndustry}
              onChange={(e) => onUpdateSettings({ maxArticlesPerIndustry: Number(e.target.value) || 5 })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md font-mono tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="cfg-top-count" className="block text-xs font-medium text-[#475569] mb-1.5">
              Top Innovations in Newsletter
            </label>
            <input
              id="cfg-top-count"
              type="number"
              min={3}
              max={15}
              value={settings.topInnovationsCount}
              onChange={(e) => onUpdateSettings({ topInnovationsCount: Number(e.target.value) || 8 })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="cfg-score" className="flex items-center justify-between text-xs font-medium text-[#475569] mb-1.5">
              <span>Minimum Innovation Score Threshold</span>
              <span className="font-mono tabular-nums text-[#0F172A]">{settings.minInnovationScore.toFixed(1)} / 10</span>
            </label>
            <input
              id="cfg-score"
              type="range"
              min={1}
              max={9}
              step={0.5}
              value={settings.minInnovationScore}
              onChange={(e) => onUpdateSettings({ minInnovationScore: Number(e.target.value) })}
              className="w-full accent-[#0F3D5E]"
            />
          </div>
        </div>

        <label className="flex items-start gap-3 pt-4 border-t border-[#F1F5F9] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.demoMode}
            onChange={(e) => onUpdateSettings({ demoMode: e.target.checked })}
            className="mt-0.5 accent-[#0F3D5E]"
          />
          <span className="text-xs text-[#334155] leading-relaxed">
            <strong className="font-medium text-[#0F172A] block">Run discovery cycle in Demo Mode</strong>
            Uncheck to fetch live public RSS feeds through the server proxy when clicking Run Discovery Cycle.
          </span>
        </label>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#0F172A]">Local Python Runtime &amp; SMTP Status</h2>
        <div className="divide-y divide-[#F1F5F9] text-sm">
          <StatusRow label="Ollama Model (Free Local LLM)" value={settings.ollamaModel} />
          <StatusRow label="Ollama Base URL" value={settings.ollamaEndpoint} mono />
          <StatusRow label="Gmail SMTP Host" value="smtp.gmail.com:587 (TLS)" mono />
          <StatusRow label="Live Email Dispatch Guard" value="Disabled until LIVE_EMAIL_ENABLED=true in local .env" />
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-3">
        <h2 className="text-base font-semibold text-[#0F172A]">Windows Task Scheduler Quick Setup</h2>
        <p className="text-xs text-[#475569] leading-relaxed">
          To run InnovateRadar AI automatically without leaving Streamlit open, point Windows Task Scheduler at your virtual environment Python executable:
        </p>
        <pre className="p-4 rounded-md bg-[#0F172A] text-[#E2E8F0] text-xs font-mono overflow-x-auto leading-relaxed">
{`Program:   C:\\path\\to\\InnovateRadar\\.venv\\Scripts\\python.exe
Arguments: main.py --once --send
Start in:  C:\\path\\to\\InnovateRadar
Schedule:  ${settings.frequency === 'weekly' ? 'Weekly (Monday)' : 'Daily'} at ${settings.scheduleTime}`}
        </pre>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">Reset Local Preview State</h2>
          <p className="text-xs text-[#64748B]">Restore default sample innovations, subscribers, sources, and settings.</p>
        </div>
        <button
          onClick={onResetWorkspace}
          className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD5E1] text-[#B91C1C] hover:bg-[#FEF2F2] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Reset Sample Data
        </button>
      </div>
    </div>
  );
}

function StatusRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
      <span className="text-[#475569]">{label}</span>
      <span className={`text-[#0F172A] ${mono ? 'font-mono' : 'font-medium'}`}>{value}</span>
    </div>
  );
}
