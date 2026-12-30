import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';

interface PythonFile {
  relativePath: string;
  content: string;
  sizeBytes: number;
}

export function PythonExportView() {
  const [files, setFiles] = useState<PythonFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/python-project')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: { files: PythonFile[] }) => {
        if (!active) return;
        setFiles(data.files);
        const preferred = data.files.find((f) => f.relativePath === 'README.md') || data.files[0];
        if (preferred) setSelectedPath(preferred.relativePath);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load Python codebase.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentFile = files.find((f) => f.relativePath === selectedPath) ?? null;

  const handleCopy = async () => {
    if (!currentFile) return;
    try {
      await navigator.clipboard.writeText(currentFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard access was denied by the browser.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            InnovateRadar Python Project (CrewAI + Ollama + Streamlit + SQLite)
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            {files.length} complete executable files packaged for Windows. Zero paid API keys required—uses local Ollama and optional Gmail App Password.
          </p>
        </div>
        <a
          href="/api/python-project/download"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-[#0F3D5E] text-white hover:bg-[#0B2D46] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Download InnovateRadar.zip
        </a>
      </div>

      {loading ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-sm text-[#64748B]">
          Loading Python project files...
        </div>
      ) : error ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-sm text-[#B91C1C]">
          Failed to load project archive: {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
              InnovateRadar/ ({files.length} files)
            </div>
            <div className="divide-y divide-[#F1F5F9] max-h-[620px] overflow-y-auto">
              {files.map((file) => {
                const active = file.relativePath === selectedPath;
                return (
                  <button
                    key={file.relativePath}
                    onClick={() => setSelectedPath(file.relativePath)}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      active ? 'bg-[#F0F5F9] text-[#0F3D5E] font-medium' : 'text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 text-[#64748B]" />
                      <span className="font-mono truncate">{file.relativePath}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#64748B] shrink-0">
                      {(file.sizeBytes / 1024).toFixed(1)}k
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between gap-4 text-xs">
              <span className="font-mono text-[#E2E8F0] truncate">
                InnovateRadar/{currentFile?.relativePath}
              </span>
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#334155] text-[#CBD5E1] hover:text-white hover:border-[#64748B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy file'}
              </button>
            </div>
            <pre className="p-4 overflow-auto max-h-[620px] text-xs font-mono leading-relaxed text-[#E2E8F0]">
              <code>{currentFile?.content ?? ''}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
