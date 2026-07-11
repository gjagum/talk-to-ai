import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { FileText, Upload, Trash2, Loader2, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { API_BASE, API_PREFIX } from '../../lib/api';

/**
 * KnowledgeManager — upload & manage reference documents for an agent.
 *
 * Renders under the Booking Agent on the Bookings page. A user drops in
 * booking-domain documents (.txt / .md / .pdf); the backend extracts,
 * chunks, and embeds them (OpenAI text-embedding-3-small). During a call the
 * agent's `gja_search_knowledge` tool retrieves the top matching passages
 * and answers from them — a tool-based RAG flow.
 *
 * Endpoints (public, allowlisted to `receptionist`):
 *   GET    /api/agents/<name>/documents
 *   POST   /api/agents/<name>/documents   (multipart, one or many files)
 *   DELETE /api/agents/<name>/documents/<id>
 *
 * Multipart upload can't use the JSON api helpers, so this component calls
 * fetch directly with FormData.
 */
interface KnowledgeDoc {
  id: number | string;
  filename: string;
  status?: string;
  chunk_count?: number;
  char_count?: number;
  [key: string]: unknown;
}

interface DocumentsResponse {
  documents?: KnowledgeDoc[];
}

export default function KnowledgeManager({ agentName = 'receptionist' }: { agentName?: string }) {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_BASE}${API_PREFIX}/agents/${encodeURIComponent(agentName)}/documents`
      );
      if (!res.ok) throw new Error(`Failed to load documents (${res.status})`);
      const data = (await res.json()) as DocumentsResponse;
      setDocs(data.documents || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, [agentName]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);

  const uploadFiles = useCallback(
    async (fileList: FileList | null) => {
      const files = Array.from(fileList || []);
      if (files.length === 0) return;

      const allowed = /\.(txt|md|pdf)$/i;
      const bad = files.filter((f) => !allowed.test(f.name));
      if (bad.length > 0) {
        setError(
          `Unsupported file(s): ${bad.map((f) => f.name).join(', ')}. Only .txt, .md, .pdf allowed.`
        );
        return;
      }

      setUploading(true);
      setError(null);
      try {
        const form = new FormData();
        files.forEach((f) => form.append('files', f, f.name));

        const res = await fetch(
          `${API_BASE}${API_PREFIX}/agents/${encodeURIComponent(agentName)}/documents`,
          { method: 'POST', body: form }
        );
        if (!res.ok) {
          const detail = await safeError(res);
          throw new Error(detail);
        }
        const data = (await res.json()) as DocumentsResponse;
        setDocs(data.documents || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setUploading(false);
        // Reset the input so the same file can be selected again.
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [agentName]
  );

  const handleDelete = useCallback(
    async (docId: KnowledgeDoc['id']) => {
      // Optimistic-ish: just refetch on success. Keep it simple.
      try {
        const res = await fetch(
          `${API_BASE}${API_PREFIX}/agents/${encodeURIComponent(agentName)}/documents/${docId}`,
          { method: 'DELETE' }
        );
        if (!res.ok && res.status !== 204) {
          throw new Error(`Delete failed (${res.status})`);
        }
        setDocs((prev) => prev.filter((d) => d.id !== docId));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Delete failed');
      }
    },
    [agentName]
  );

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (uploading) return;
      uploadFiles(e.dataTransfer.files);
    },
    [uploadFiles, uploading]
  );

  const readyCount = docs.filter((d) => d.status === 'ready').length;
  const totalChunks = docs.reduce((sum, d) => sum + (d.chunk_count || 0), 0);

  return (
    <div className="glass-panel rounded-3xl p-6 w-full">
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
          <FileText className="w-5 h-5 text-sky-400" />
          Reference Documents
        </h2>
        <button
          type="button"
          onClick={fetchDocs}
          disabled={loading}
          className="text-slate-400 hover:text-slate-200 disabled:opacity-40"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      <p className="text-slate-400 text-sm mb-4 max-w-xl">
        Upload booking-domain documents Ryan can search during a call. When a
        customer asks a domain question, the agent retrieves the most relevant
        passages from these files to answer. PDF, Markdown, or text — up to 10 MiB each.
      </p>

      {/* Dropzone / uploader */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !uploading && fileInputRef.current?.click()}
        className={`w-full border-2 border-dashed rounded-2xl px-4 py-6 text-center cursor-pointer transition-colors ${
          dragging
            ? 'border-sky-400 bg-sky-400/10'
            : 'border-slate-700 hover:border-slate-600 bg-slate-800/30'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".txt,.md,.pdf"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files)}
        />
        {uploading ? (
          <div className="flex flex-col items-center gap-2 text-slate-300">
            <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
            <span className="text-sm">Extracting &amp; embedding…</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 text-slate-300">
            <Upload className="w-6 h-6 text-sky-400" />
            <span className="text-sm font-medium">
              Drop files here, or click to browse
            </span>
            <span className="text-xs text-slate-500">.txt · .md · .pdf</span>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-3 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">
          {error}
        </div>
      )}

      {/* Summary */}
      {docs.length > 0 && (
        <p className="mt-4 text-xs text-slate-500">
          {readyCount}/{docs.length} ready · {totalChunks} chunks indexed
        </p>
      )}

      {/* Document list */}
      <ul className="mt-2 space-y-2">
        {loading && docs.length === 0 ? (
          <li className="text-sm text-slate-400 italic flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading documents…
          </li>
        ) : docs.length === 0 ? (
          <li className="text-sm text-slate-500 italic">
            No documents yet — the agent will answer from its general persona until you upload some.
          </li>
        ) : (
          docs.map((doc) => (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-3 bg-slate-800/40 border border-slate-700/60 rounded-xl px-3 py-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm text-slate-200 truncate" title={doc.filename}>
                    {doc.filename}
                  </p>
                  <p className="text-xs text-slate-500">
                    {doc.chunk_count ?? 0} chunks · {Math.max(0, doc.char_count ?? 0).toLocaleString()} chars
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <StatusBadge status={doc.status} />
                <button
                  type="button"
                  onClick={() => handleDelete(doc.id)}
                  className="text-slate-400 hover:text-red-300 transition-colors"
                  title="Delete document"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))
        )}
      </ul>

      {docs.some((d) => d.status === 'error') && (
        <p className="mt-3 text-xs text-amber-300/80">
          Some documents failed to ingest — hover their status for details, then re-upload.
        </p>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status?: string }) {
  if (status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-2 py-0.5">
        <CheckCircle2 className="w-3 h-3" /> Ready
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-full px-2 py-0.5">
        <AlertCircle className="w-3 h-3" /> Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate-300 bg-slate-600/30 border border-slate-500/40 rounded-full px-2 py-0.5">
      <Loader2 className="w-3 h-3 animate-spin" /> {status || 'pending'}
    </span>
  );
}

async function safeError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    return typeof data.detail === 'string' ? data.detail : `Upload failed (${res.status})`;
  } catch {
    return `Upload failed (${res.status})`;
  }
}
