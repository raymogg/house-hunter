import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  createApartment,
  deleteApartment,
  importRealestateUrl,
  listApartments,
  seedSamples,
  updateApartment,
} from './api/client';
import { AddApartmentModal } from './components/AddApartmentModal';
import { ApartmentDrawer } from './components/ApartmentDrawer';
import { ComparisonTable } from './components/ComparisonTable';
import { EmptyState } from './components/EmptyState';
import { QuickAddBar } from './components/QuickAddBar';
import { YieldBandOverview } from './components/YieldBandOverview';
import type {
  Apartment,
  ApartmentInput,
  ApartmentPatch,
  ApartmentSource,
  ImportResponse,
  Note,
} from './types';

type SimpleSort = 'net_yield_desc' | 'net_takehome_desc' | 'offer_asc' | 'fees_asc';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export default function App() {
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [showPassed, setShowPassed] = useState(false);
  const [sortBy, setSortBy] = useState<SimpleSort>('net_yield_desc');

  // Modals & drawer
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSource, setModalSource] = useState<ApartmentSource>('manual');
  const [importResult, setImportResult] = useState<ImportResponse | null>(null);
  const [importing, setImporting] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'success') => {
      const id = Date.now();
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 3200);
    },
    []
  );

  const fetchApartments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const data = await listApartments();
      setApartments(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Could not connect to the backend API.'
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApartments();
  }, [fetchApartments]);

  const selectedApartment = useMemo(
    () => apartments.find((a) => a.id === selectedId) ?? null,
    [apartments, selectedId]
  );

  const filteredAndSorted = useMemo(() => {
    const query = search.trim().toLowerCase();

    const filtered = apartments.filter((apt) => {
      if (!showPassed && apt.status === 'passed') return false;
      if (query) {
        const hay = [apt.title, apt.suburb, apt.agent_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.status !== b.status) {
        if (a.status === 'passed') return 1;
        if (b.status === 'passed') return -1;
      }

      switch (sortBy) {
        case 'net_yield_desc':
          return b.metrics.net_yield_pct - a.metrics.net_yield_pct;
        case 'net_takehome_desc':
          return b.metrics.net_monthly_takehome - a.metrics.net_monthly_takehome;
        case 'offer_asc':
          return a.metrics.effective_price - b.metrics.effective_price;
        case 'fees_asc':
          return a.metrics.total_monthly_fees - b.metrics.total_monthly_fees;
        default:
          return 0;
      }
    });
  }, [apartments, search, showPassed, sortBy]);

  const handleImportUrl = async (url: string) => {
    setImporting(true);
    try {
      const res = await importRealestateUrl(url);
      setImportResult(res);
      setModalSource('realestate');
      setModalOpen(true);
    } catch (err) {
      setImportResult({
        status: 'url_only',
        message:
          err instanceof Error
            ? `${err.message} — enter details manually below.`
            : 'Could not auto-fetch listing — enter details manually below.',
        extracted_fields: [],
        data: {
          source: 'realestate',
          listing_url: url,
        },
      });
      setModalSource('realestate');
      setModalOpen(true);
    } finally {
      setImporting(false);
    }
  };

  const handleOpenManualModal = () => {
    setImportResult(null);
    setModalSource('manual');
    setModalOpen(true);
  };

  const handleCreateApartment = async (payload: ApartmentInput) => {
    const created = await createApartment(payload);
    setApartments((prev) => [created, ...prev]);
    setSelectedId(created.id);
    showToast(`Added "${created.title}".`);
  };

  const handleSavePatch = async (
    id: number,
    patch: ApartmentPatch
  ): Promise<Apartment> => {
    const updated = await updateApartment(id, patch);
    setApartments((prev) =>
      prev.map((apt) => (apt.id === id ? { ...apt, ...updated } : apt))
    );
    showToast('Saved.');
    return updated;
  };

  const handleDeleteApartment = async (id: number) => {
    const target = apartments.find((a) => a.id === id);
    await deleteApartment(id);
    setApartments((prev) => prev.filter((a) => a.id !== id));
    if (selectedId === id) setSelectedId(null);
    showToast(target ? `Removed "${target.title}".` : 'Removed.', 'info');
  };

  const handleNotesChanged = (apartmentId: number, notes: Note[]) => {
    setApartments((prev) =>
      prev.map((a) =>
        a.id === apartmentId ? { ...a, notes, notes_count: notes.length } : a
      )
    );
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    try {
      const seeded = await seedSamples();
      if (seeded.length > 0) {
        setApartments(seeded);
      } else {
        await fetchApartments(true);
      }
      showToast('Loaded sample apartments.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to load samples.',
        'error'
      );
    } finally {
      setSeeding(false);
    }
  };

  const passedCount = apartments.filter((a) => a.status === 'passed').length;

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#18181B]">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-[#E7E5E4] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <h1 className="text-base font-bold tracking-tight text-[#18181B]">
              House Hunter
            </h1>
          </div>

          <button
            type="button"
            onClick={() => fetchApartments(true)}
            title="Refresh"
            className="rounded-lg p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <QuickAddBar
          inputRef={importInputRef}
          onImportUrl={handleImportUrl}
          onAddOffMarket={handleOpenManualModal}
          importing={importing}
        />

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E5E4] bg-white py-16 text-stone-500">
            <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
            <p className="mt-2.5 text-sm">Loading apartments…</p>
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-rose-500" />
            <p className="mt-2 text-sm font-semibold text-[#18181B]">
              Unable to reach the backend
            </p>
            <p className="mt-1 text-xs text-stone-500">{loadError}</p>
            <button
              type="button"
              onClick={() => fetchApartments()}
              className="mt-4 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : apartments.length === 0 ? (
          <EmptyState
            onFocusImport={() => importInputRef.current?.focus()}
            onAddManual={handleOpenManualModal}
            onSeedSamples={handleSeedSamples}
            seeding={seeding}
          />
        ) : (
          <>
            {/* 1. Simple High-Level Overview at the Top */}
            <YieldBandOverview
              apartments={filteredAndSorted}
              selectedId={selectedId}
              onSelect={(apt) => setSelectedId(apt.id)}
            />

            {/* 2. Detailed Values with Bands Below */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-[#18181B]">
                  Details &amp; Bands
                  <span className="ml-2 font-normal text-stone-400 tabular-nums">
                    ({filteredAndSorted.length})
                  </span>
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter…"
                      className="w-40 rounded-xl border border-[#E7E5E4] bg-white py-1.5 pl-8 pr-6 text-xs text-[#18181B] placeholder:text-stone-400 focus:border-teal-600 focus:outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {passedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowPassed((v) => !v)}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        showPassed
                          ? 'border-teal-200 bg-teal-50 text-teal-800'
                          : 'border-[#E7E5E4] bg-white text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      {showPassed ? 'Hide' : 'Show'} Passed ({passedCount})
                    </button>
                  )}

                  <select
                    aria-label="Sort apartments"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SimpleSort)}
                    className="rounded-xl border border-[#E7E5E4] bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 focus:border-teal-600 focus:outline-none cursor-pointer"
                  >
                    <option value="net_yield_desc">Sort: Net Yield</option>
                    <option value="net_takehome_desc">Sort: Net / month</option>
                    <option value="offer_asc">Sort: Offer Price</option>
                    <option value="fees_asc">Sort: Lowest Fees</option>
                  </select>
                </div>
              </div>

              <ComparisonTable
                apartments={filteredAndSorted}
                selectedId={selectedId}
                onSelect={(apt) => setSelectedId(apt.id)}
              />
            </section>
          </>
        )}
      </main>

      <AddApartmentModal
        open={modalOpen}
        initialSource={modalSource}
        importResult={importResult}
        onClose={() => setModalOpen(false)}
        onSubmit={handleCreateApartment}
      />

      <ApartmentDrawer
        apartment={selectedApartment}
        onClose={() => setSelectedId(null)}
        onSavePatch={handleSavePatch}
        onDelete={handleDeleteApartment}
        onNotesChanged={handleNotesChanged}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
