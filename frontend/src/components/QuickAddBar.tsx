import { useState, type FormEvent, type RefObject } from 'react';
import { ArrowRight, Link2, Loader2, Plus } from 'lucide-react';

interface QuickAddBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  onImportUrl: (url: string) => Promise<void>;
  onAddOffMarket: () => void;
  importing: boolean;
}

export function QuickAddBar({
  inputRef,
  onImportUrl,
  onAddOffMarket,
  importing,
}: QuickAddBarProps) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Paste a realestate.com.au listing URL first.');
      inputRef.current?.focus();
      return;
    }
    setError(null);
    await onImportUrl(trimmed);
    setUrl('');
  };

  return (
    <div className="rounded-2xl border border-[#E7E5E4] bg-white p-3 sm:p-4 shadow-xs">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              ref={inputRef}
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste a realestate.com.au apartment URL to import details…"
              className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 py-2.5 pl-10 pr-4 text-sm text-[#18181B] placeholder:text-stone-400 transition focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/15"
            />
          </div>
          <button
            type="submit"
            disabled={importing}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60 cursor-pointer shrink-0"
          >
            {importing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Importing…</span>
              </>
            ) : (
              <>
                <span>Import Link</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="hidden h-7 w-px bg-[#E7E5E4] lg:block" />

        <button
          type="button"
          onClick={onAddOffMarket}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] bg-white px-4 py-2.5 text-sm font-semibold text-[#18181B] shadow-xs transition hover:border-stone-300 hover:bg-stone-50 active:scale-[0.99] cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4 text-teal-700" />
          <span>Add Off-Market</span>
        </button>
      </div>
      {error && (
        <p className="mt-2 pl-1 text-xs font-medium text-rose-600">{error}</p>
      )}
    </div>
  );
}
