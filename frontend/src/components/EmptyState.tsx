import { Building2, Link2, Plus, Sparkles } from 'lucide-react';

interface EmptyStateProps {
  onFocusImport: () => void;
  onAddManual: () => void;
  onSeedSamples: () => void;
  seeding: boolean;
}

export function EmptyState({
  onFocusImport,
  onAddManual,
  onSeedSamples,
  seeding,
}: EmptyStateProps) {
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-[#E7E5E4] bg-white p-8 sm:p-12 shadow-xs text-center">
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/70">
        <Building2 className="h-7 w-7" />
      </div>
      <h2 className="text-2xl font-bold tracking-tight text-[#18181B]">
        Compare your apartment shortlist side by side
      </h2>
      <p className="mx-auto mt-2.5 max-w-xl text-sm sm:text-base text-stone-600 leading-relaxed">
        Add listings from <span className="font-medium text-stone-800">realestate.com.au</span> or
        off-market opportunities from agents. Tweak offer prices and rental yields with live
        sliders to see true monthly take-home cashflow after strata and council fees.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={onFocusImport}
          className="group flex flex-col items-center rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/60 p-5 text-left transition hover:border-teal-300 hover:bg-teal-50/40 cursor-pointer"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-white text-teal-700 shadow-xs ring-1 ring-stone-200 group-hover:ring-teal-200">
            <Link2 className="h-5 w-5" />
          </div>
          <span className="text-sm font-semibold text-[#18181B]">
            Paste a Listing Link
          </span>
          <span className="mt-1 text-center text-xs text-stone-500">
            Import from realestate.com.au or smart-paste text
          </span>
        </button>

        <button
          type="button"
          onClick={onAddManual}
          className="group flex flex-col items-center rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/60 p-5 text-left transition hover:border-teal-300 hover:bg-teal-50/40 cursor-pointer"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-white text-stone-800 shadow-xs ring-1 ring-stone-200 group-hover:ring-teal-200 group-hover:text-teal-700">
            <Plus className="h-5 w-5" />
          </div>
          <span className="text-sm font-semibold text-[#18181B]">
            Add Off-Market
          </span>
          <span className="mt-1 text-center text-xs text-stone-500">
            Enter agent-sourced deals, strata & council rates
          </span>
        </button>

        <button
          type="button"
          onClick={onSeedSamples}
          disabled={seeding}
          className="group flex flex-col items-center rounded-xl border border-teal-200/80 bg-teal-50/50 p-5 text-left transition hover:border-teal-400 hover:bg-teal-50 disabled:opacity-60 cursor-pointer"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-teal-700 text-white shadow-xs">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="text-sm font-semibold text-teal-950">
            {seeding ? 'Loading samples…' : 'Load 4 Sample Apartments'}
          </span>
          <span className="mt-1 text-center text-xs text-teal-800/80">
            Explore the simulator & comparison matrix right away
          </span>
        </button>
      </div>
    </div>
  );
}
