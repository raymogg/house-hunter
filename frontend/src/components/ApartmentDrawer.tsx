import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  MessageSquare,
  Pencil,
  Phone,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  createNote,
  deleteNote,
  getApartment,
  updateNote,
} from '../api/client';
import {
  AU_STATES,
  NOTE_CATEGORY_CONFIG,
  STATUS_CONFIG,
  type Apartment,
  type ApartmentPatch,
  type ApartmentSource,
  type ApartmentStatus,
  type Note,
  type NoteCategory,
} from '../types';
import {
  calculateMetrics,
  calculateYieldBands,
  formatAUD,
  formatPct,
  formatRelativeDate,
  weeklyRentToYieldPct,
} from '../utils/finance';

interface ApartmentDrawerProps {
  apartment: Apartment | null;
  onClose: () => void;
  onSavePatch: (id: number, patch: ApartmentPatch) => Promise<Apartment>;
  onDelete: (id: number) => Promise<void>;
  onNotesChanged: (apartmentId: number, notes: Note[]) => void;
}

type DrawerTab = 'details' | 'notes';
type FeePeriod = 'annual' | 'quarter';

interface DraftState {
  title: string;
  suburb: string;
  state: string;
  source: ApartmentSource;
  listing_url: string;
  bedrooms: string;
  bathrooms: string;
  parking: string;
  internal_sqm: string;
  asking_price: number;
  our_offer: number;
  weekly_rent: number;
  body_corp_annual: number;
  council_fees_annual: number;
  other_annual_fees: number;
  management_fee_pct: number;
  agent_name: string;
  agent_phone: string;
}

function buildDraft(apt: Apartment): DraftState {
  return {
    title: apt.title,
    suburb: apt.suburb ?? '',
    state: apt.state ?? 'QLD',
    source: apt.source,
    listing_url: apt.listing_url ?? '',
    bedrooms: apt.bedrooms != null ? String(apt.bedrooms) : '',
    bathrooms: apt.bathrooms != null ? String(apt.bathrooms) : '',
    parking: apt.parking != null ? String(apt.parking) : '',
    internal_sqm: apt.internal_sqm != null ? String(apt.internal_sqm) : '',
    asking_price: apt.asking_price,
    our_offer: apt.our_offer > 0 ? apt.our_offer : apt.asking_price,
    weekly_rent: Math.round(apt.metrics.weekly_rent),
    body_corp_annual: apt.body_corp_annual,
    council_fees_annual: apt.council_fees_annual,
    other_annual_fees: apt.other_annual_fees,
    management_fee_pct: apt.management_fee_pct,
    agent_name: apt.agent_name ?? '',
    agent_phone: apt.agent_phone ?? '',
  };
}

export function ApartmentDrawer({
  apartment,
  onClose,
  onSavePatch,
  onDelete,
  onNotesChanged,
}: ApartmentDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('details');
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [bodyCorpPeriod, setBodyCorpPeriod] = useState<FeePeriod>('quarter');
  const [councilPeriod, setCouncilPeriod] = useState<FeePeriod>('annual');
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Notes state
  const [notes, setNotes] = useState<Note[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('agent_call');
  const [noteAuthor, setNoteAuthor] = useState<string>('Me');
  const [noteContent, setNoteContent] = useState('');
  const [postingNote, setPostingNote] = useState(false);

  // Inline note editing
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [editingCategory, setEditingCategory] = useState<NoteCategory>('general');
  const [savingNoteId, setSavingNoteId] = useState<number | null>(null);

  useEffect(() => {
    if (!apartment) {
      setDraft(null);
      return;
    }
    setDraft(buildDraft(apartment));
    setShowMoreDetails(false);
    setEditingTitle(false);
    setActiveTab('details');
    setConfirmDiscard(false);
    setConfirmDelete(false);
    setError(null);
    setEditingNoteId(null);
    setNotes(apartment.notes ?? []);

    let cancelled = false;
    setLoadingNotes(true);
    getApartment(apartment.id)
      .then((full) => {
        if (!cancelled) setNotes(full.notes ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingNotes(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apartment?.id]);

  const savedDraft = useMemo(
    () => (apartment ? buildDraft(apartment) : null),
    [apartment]
  );

  const hasChanges = useMemo(() => {
    if (!draft || !savedDraft) return false;
    return (
      draft.title !== savedDraft.title ||
      draft.suburb !== savedDraft.suburb ||
      draft.state !== savedDraft.state ||
      draft.source !== savedDraft.source ||
      draft.listing_url !== savedDraft.listing_url ||
      draft.bedrooms !== savedDraft.bedrooms ||
      draft.bathrooms !== savedDraft.bathrooms ||
      draft.parking !== savedDraft.parking ||
      draft.internal_sqm !== savedDraft.internal_sqm ||
      Math.round(draft.asking_price) !== Math.round(savedDraft.asking_price) ||
      Math.round(draft.our_offer) !== Math.round(savedDraft.our_offer) ||
      Math.round(draft.weekly_rent) !== Math.round(savedDraft.weekly_rent) ||
      Math.round(draft.body_corp_annual) !== Math.round(savedDraft.body_corp_annual) ||
      Math.round(draft.council_fees_annual) !== Math.round(savedDraft.council_fees_annual) ||
      Math.round(draft.other_annual_fees) !== Math.round(savedDraft.other_annual_fees) ||
      Math.abs(draft.management_fee_pct - savedDraft.management_fee_pct) > 0.004 ||
      draft.agent_name !== savedDraft.agent_name ||
      draft.agent_phone !== savedDraft.agent_phone
    );
  }, [draft, savedDraft]);

  const requestClose = () => {
    if (hasChanges) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!apartment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingTitle) {
          setEditingTitle(false);
          return;
        }
        if (hasChanges) {
          setConfirmDiscard(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [apartment, hasChanges, editingTitle, onClose]);

  const liveMetrics = useMemo(() => {
    if (!draft) return null;
    return calculateMetrics({
      asking_price: draft.asking_price,
      our_offer: draft.our_offer,
      weekly_rent: draft.weekly_rent,
      body_corp_annual: draft.body_corp_annual,
      council_fees_annual: draft.council_fees_annual,
      other_annual_fees: draft.other_annual_fees,
      management_fee_pct: draft.management_fee_pct,
    });
  }, [draft]);

  const liveBands = useMemo(() => {
    if (!draft) return null;
    return calculateYieldBands({
      asking_price: draft.asking_price,
      our_offer: draft.our_offer,
      weekly_rent: draft.weekly_rent,
      body_corp_annual: draft.body_corp_annual,
      council_fees_annual: draft.council_fees_annual,
      other_annual_fees: draft.other_annual_fees,
      management_fee_pct: draft.management_fee_pct,
    });
  }, [draft]);

  if (!apartment || !draft || !liveMetrics || !liveBands) return null;

  const netDelta =
    liveMetrics.net_monthly_takehome - apartment.metrics.net_monthly_takehome;
  const showDelta = Math.abs(netDelta) >= 1;

  const baseAnchor =
    draft.asking_price > 0 ? draft.asking_price : Math.max(300000, draft.our_offer);
  const sliderMinOffer = Math.min(
    Math.max(50000, Math.floor((baseAnchor * 0.75) / 5000) * 5000),
    Math.floor(draft.our_offer / 5000) * 5000
  );
  const sliderMaxOffer = Math.max(
    Math.ceil((baseAnchor * 1.15) / 5000) * 5000,
    Math.ceil(draft.our_offer / 5000) * 5000
  );
  const sliderMinRent = Math.min(200, Math.floor(draft.weekly_rent / 50) * 50);
  const sliderMaxRent = Math.max(1200, Math.ceil((draft.weekly_rent + 200) / 50) * 50);

  const handleSave = async () => {
    if (!draft.title.trim()) {
      setError('Property name cannot be empty.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const effectivePrice =
        draft.our_offer > 0 ? draft.our_offer : draft.asking_price;
      const computedYield = weeklyRentToYieldPct(draft.weekly_rent, effectivePrice);

      const updated = await onSavePatch(apartment.id, {
        title: draft.title.trim(),
        suburb: draft.suburb.trim() || null,
        state: draft.state || null,
        source: draft.source,
        listing_url: draft.listing_url.trim() || null,
        bedrooms: draft.bedrooms !== '' ? parseInt(draft.bedrooms, 10) : null,
        bathrooms: draft.bathrooms !== '' ? parseInt(draft.bathrooms, 10) : null,
        parking: draft.parking !== '' ? parseInt(draft.parking, 10) : null,
        internal_sqm:
          draft.internal_sqm !== '' ? parseInt(draft.internal_sqm, 10) : null,
        asking_price: Math.round(draft.asking_price),
        our_offer: Math.round(draft.our_offer),
        estimated_rental_yield: computedYield,
        body_corp_annual: Math.round(draft.body_corp_annual),
        council_fees_annual: Math.round(draft.council_fees_annual),
        other_annual_fees: Math.round(draft.other_annual_fees),
        management_fee_pct: Number(draft.management_fee_pct.toFixed(2)),
        agent_name: draft.agent_name.trim() || null,
        agent_phone: draft.agent_phone.trim() || null,
      });
      setDraft(buildDraft(updated));
      setEditingTitle(false);
      setConfirmDiscard(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(buildDraft(apartment));
    setConfirmDiscard(false);
    setError(null);
  };

  const handleStatusChange = async (nextStatus: ApartmentStatus) => {
    setStatusSaving(true);
    try {
      await onSavePatch(apartment.id, { status: nextStatus });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setStatusSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(apartment.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete apartment.');
      setDeleting(false);
    }
  };

  const handleAddNote = async () => {
    const trimmed = noteContent.trim();
    if (!trimmed) return;
    setPostingNote(true);
    setError(null);
    try {
      const created = await createNote(apartment.id, {
        category: noteCategory,
        author: noteAuthor.trim() || null,
        content: trimmed,
      });
      const nextNotes = [created, ...notes];
      setNotes(nextNotes);
      onNotesChanged(apartment.id, nextNotes);
      setNoteContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add note.');
    } finally {
      setPostingNote(false);
    }
  };

  const handleSaveEditNote = async (noteId: number) => {
    const trimmed = editingContent.trim();
    if (!trimmed) return;
    setSavingNoteId(noteId);
    try {
      const updated = await updateNote(noteId, {
        category: editingCategory,
        content: trimmed,
      });
      const nextNotes = notes.map((n) => (n.id === noteId ? updated : n));
      setNotes(nextNotes);
      onNotesChanged(apartment.id, nextNotes);
      setEditingNoteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update note.');
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleDeleteNote = async (noteId: number) => {
    setSavingNoteId(noteId);
    try {
      await deleteNote(noteId);
      const nextNotes = notes.filter((n) => n.id !== noteId);
      setNotes(nextNotes);
      onNotesChanged(apartment.id, nextNotes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete note.');
    } finally {
      setSavingNoteId(null);
    }
  };

  const statusCfg = STATUS_CONFIG[apartment.status] ?? STATUS_CONFIG.considering;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <aside className="relative flex h-full w-full max-w-xl flex-col border-l border-[#E7E5E4] bg-[#F8F7F4] shadow-2xl">
        {/* Unsaved discard warning */}
        {confirmDiscard && (
          <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-950">
            <span className="font-semibold">Discard unsaved changes?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="border-b border-[#E7E5E4] bg-white px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {editingTitle ? (
                  <input
                    type="text"
                    autoFocus
                    value={draft.title}
                    onChange={(e) =>
                      setDraft((p) => (p ? { ...p, title: e.target.value } : p))
                    }
                    onBlur={() => setEditingTitle(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setEditingTitle(false);
                      }
                    }}
                    placeholder="Apartment name / address"
                    className="min-w-0 flex-1 rounded-lg border border-teal-500 bg-white px-2 py-0.5 text-lg font-bold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingTitle(true)}
                    title="Click to edit name"
                    className="group inline-flex min-w-0 items-center gap-1.5 rounded-lg -ml-1.5 px-1.5 py-0.5 text-left transition hover:bg-stone-100 cursor-text"
                  >
                    <h2 className="truncate text-lg font-bold text-[#18181B]">
                      {draft.title || apartment.title}
                    </h2>
                    <Pencil className="h-3.5 w-3.5 shrink-0 text-stone-300 transition group-hover:text-stone-600" />
                  </button>
                )}
                {draft.listing_url && (
                  <a
                    href={draft.listing_url}
                    target="_blank"
                    rel="noreferrer"
                    title="Open listing"
                    className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 hover:bg-stone-200 shrink-0"
                  >
                    Listing
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              {draft.agent_name && (
                <p className="mt-1 text-xs text-stone-500">
                  Agent: <span className="font-medium text-stone-700">{draft.agent_name}</span>
                  {draft.agent_phone && (
                    <a
                      href={`tel:${draft.agent_phone}`}
                      className="ml-2 inline-flex items-center gap-1 text-teal-700 hover:underline tabular-nums"
                    >
                      <Phone className="h-3 w-3" />
                      {draft.agent_phone}
                    </a>
                  )}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="relative">
                <select
                  aria-label="Apartment status"
                  disabled={statusSaving}
                  value={apartment.status}
                  onChange={(e) =>
                    handleStatusChange(e.target.value as ApartmentStatus)
                  }
                  className={`appearance-none rounded-full border py-1 pl-3 pr-7 text-xs font-semibold transition focus:outline-none cursor-pointer ${statusCfg.bg} ${statusCfg.text} ${statusCfg.border}`}
                >
                  {(Object.keys(STATUS_CONFIG) as ApartmentStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {STATUS_CONFIG[st].label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-60" />
              </div>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  title="Delete apartment"
                  className="rounded-lg p-1.5 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : (
                <div className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px]">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleConfirmDelete}
                    className="font-bold text-rose-700 hover:underline cursor-pointer"
                  >
                    {deleting ? 'Deleting…' : 'Delete'}
                  </button>
                  <span className="text-rose-300">|</span>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-stone-600 hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={requestClose}
                aria-label="Close"
                className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Simple 2-Tab Bar */}
          <div className="mt-4 flex gap-1 rounded-xl border border-[#E7E5E4] bg-[#F8F7F4] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'details'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              Numbers &amp; Details
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'notes'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Notes ({notes.length})
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {activeTab === 'details' ? (
            <>
              {/* High-Level Yield & Take-Home Summary + Bands */}
              <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-xs space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs font-medium text-stone-500">
                      Net Take-Home / mo
                    </span>
                    <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                      <span
                        className={`text-2xl font-bold tracking-tight ${
                          liveMetrics.net_monthly_takehome >= 0
                            ? 'text-teal-800'
                            : 'text-rose-600'
                        }`}
                      >
                        {formatAUD(liveMetrics.net_monthly_takehome)}
                      </span>
                      {showDelta && (
                        <span
                          className={`text-xs font-semibold ${
                            netDelta > 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {formatAUD(netDelta, true)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-400 tabular-nums">
                      Band: {formatAUD(liveBands.low.net_monthly_takehome)} –{' '}
                      {formatAUD(liveBands.high.net_monthly_takehome)}
                    </p>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-stone-500">
                      Net Yield
                    </span>
                    <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                      <span className="text-2xl font-bold tracking-tight text-[#18181B]">
                        {formatPct(liveMetrics.net_yield_pct, 2)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-400 tabular-nums">
                      Band: {formatPct(liveBands.low.net_yield_pct, 1)} –{' '}
                      {formatPct(liveBands.high.net_yield_pct, 1)}
                    </p>
                  </div>
                </div>

                {/* Compact Sensitivity Band Breakdown */}
                <div className="border-t border-[#E7E5E4] pt-3.5">
                  <div className="grid grid-cols-4 text-[11px] font-semibold uppercase tracking-wider text-stone-400 pb-1.5">
                    <span>Scenario</span>
                    <span className="text-right">Price</span>
                    <span className="text-right">Rent / wk</span>
                    <span className="text-right">Net Yield</span>
                  </div>
                  <div className="divide-y divide-stone-100 text-xs tabular-nums">
                    <div className="grid grid-cols-4 py-1.5 text-stone-500">
                      <span>Conservative</span>
                      <span className="text-right">{formatAUD(liveBands.low.price)}</span>
                      <span className="text-right">{formatAUD(liveBands.low.weekly_rent)}</span>
                      <span className="text-right font-semibold text-stone-700">
                        {formatPct(liveBands.low.net_yield_pct, 1)}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 py-1.5 font-semibold text-[#18181B] bg-teal-50/40 -mx-2 px-2 rounded-lg">
                      <span className="text-teal-800">Your Estimate</span>
                      <span className="text-right">{formatAUD(liveBands.base.price)}</span>
                      <span className="text-right">{formatAUD(liveBands.base.weekly_rent)}</span>
                      <span className="text-right text-teal-800">
                        {formatPct(liveBands.base.net_yield_pct, 2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 py-1.5 text-stone-500">
                      <span>Optimistic</span>
                      <span className="text-right">{formatAUD(liveBands.high.price)}</span>
                      <span className="text-right">{formatAUD(liveBands.high.weekly_rent)}</span>
                      <span className="text-right font-semibold text-teal-700">
                        {formatPct(liveBands.high.net_yield_pct, 1)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-stone-400">
                    Conservative = +15% price, -10% rent · Optimistic = -15% price, +10% rent
                  </p>
                </div>
              </div>

              {/* Editable Core Numbers */}
              <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-xs space-y-5">
                {/* Offer Price */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-[#18181B]">
                      Our Offer Price
                    </label>
                    <div className="flex items-center gap-1">
                      <span className="text-sm text-stone-400">$</span>
                      <input
                        type="number"
                        min="0"
                        step="5000"
                        value={Math.round(draft.our_offer)}
                        onChange={(e) =>
                          setDraft((p) =>
                            p
                              ? { ...p, our_offer: Math.max(0, Number(e.target.value) || 0) }
                              : p
                          )
                        }
                        className="w-32 rounded-xl border border-[#E7E5E4] bg-[#F8F7F4] px-3 py-1.5 text-right text-sm font-bold text-[#18181B] tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                  <input
                    type="range"
                    className="yield-slider"
                    min={sliderMinOffer}
                    max={sliderMaxOffer}
                    step={5000}
                    value={draft.our_offer}
                    onChange={(e) =>
                      setDraft((p) =>
                        p ? { ...p, our_offer: Number(e.target.value) } : p
                      )
                    }
                  />
                </div>

                {/* Weekly Rent (Independent Input -> Yield updates automatically) */}
                <div className="space-y-2 border-t border-stone-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="text-sm font-semibold text-[#18181B]">
                        Estimated Rent
                      </label>
                      <p className="text-xs text-stone-500 tabular-nums">
                        {formatPct(liveBands.base.gross_yield_pct, 2)} gross ·{' '}
                        {formatAUD(liveMetrics.gross_monthly_rent)}/mo
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-sm text-stone-400">$</span>
                      <input
                        type="number"
                        min="0"
                        step="10"
                        value={Math.round(draft.weekly_rent)}
                        onChange={(e) =>
                          setDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  weekly_rent: Math.max(0, Number(e.target.value) || 0),
                                }
                              : p
                          )
                        }
                        className="w-24 rounded-xl border border-[#E7E5E4] bg-[#F8F7F4] px-3 py-1.5 text-right text-sm font-bold text-[#18181B] tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                      />
                      <span className="text-xs font-medium text-stone-500">/wk</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    className="yield-slider"
                    min={sliderMinRent}
                    max={sliderMaxRent}
                    step={10}
                    value={draft.weekly_rent}
                    onChange={(e) =>
                      setDraft((p) =>
                        p ? { ...p, weekly_rent: Number(e.target.value) } : p
                      )
                    }
                  />
                </div>

                {/* Asking Price, Body Corp, Council */}
                <div className="grid grid-cols-1 gap-3 border-t border-stone-100 pt-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-stone-600">
                      Asking Price
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="5000"
                      value={Math.round(draft.asking_price)}
                      onChange={(e) =>
                        setDraft((p) =>
                          p
                            ? { ...p, asking_price: Math.max(0, Number(e.target.value) || 0) }
                            : p
                        )
                      }
                      className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm font-semibold tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-stone-600">Body Corp</label>
                      <button
                        type="button"
                        onClick={() =>
                          setBodyCorpPeriod((p) => (p === 'quarter' ? 'annual' : 'quarter'))
                        }
                        className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        {bodyCorpPeriod === 'quarter' ? '/qtr' : '/yr'}
                      </button>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={Math.round(
                        bodyCorpPeriod === 'quarter'
                          ? draft.body_corp_annual / 4
                          : draft.body_corp_annual
                      )}
                      onChange={(e) => {
                        const raw = Math.max(0, Number(e.target.value) || 0);
                        setDraft((p) =>
                          p
                            ? {
                                ...p,
                                body_corp_annual:
                                  bodyCorpPeriod === 'quarter' ? raw * 4 : raw,
                              }
                            : p
                        );
                      }}
                      className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm font-semibold tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-stone-600">Council</label>
                      <button
                        type="button"
                        onClick={() =>
                          setCouncilPeriod((p) => (p === 'quarter' ? 'annual' : 'quarter'))
                        }
                        className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        {councilPeriod === 'quarter' ? '/qtr' : '/yr'}
                      </button>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={Math.round(
                        councilPeriod === 'quarter'
                          ? draft.council_fees_annual / 4
                          : draft.council_fees_annual
                      )}
                      onChange={(e) => {
                        const raw = Math.max(0, Number(e.target.value) || 0);
                        setDraft((p) =>
                          p
                            ? {
                                ...p,
                                council_fees_annual:
                                  councilPeriod === 'quarter' ? raw * 4 : raw,
                              }
                            : p
                        );
                      }}
                      className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm font-semibold tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Collapsible Full Property & Agent Details */}
              <div className="rounded-2xl border border-[#E7E5E4] bg-white shadow-xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowMoreDetails((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-semibold text-stone-600 hover:bg-[#F8F7F4]/60 cursor-pointer"
                >
                  <span>Property, Agent &amp; Extra Costs</span>
                  {showMoreDetails ? (
                    <ChevronUp className="h-4 w-4 text-stone-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-stone-400" />
                  )}
                </button>

                {showMoreDetails && (
                  <div className="border-t border-[#E7E5E4] p-5 space-y-4">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Property Name / Address
                      </label>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) =>
                          setDraft((p) => (p ? { ...p, title: e.target.value } : p))
                        }
                        className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Suburb
                        </label>
                        <input
                          type="text"
                          value={draft.suburb}
                          onChange={(e) =>
                            setDraft((p) => (p ? { ...p, suburb: e.target.value } : p))
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          State
                        </label>
                        <select
                          value={draft.state}
                          onChange={(e) =>
                            setDraft((p) => (p ? { ...p, state: e.target.value } : p))
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                        >
                          {AU_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Listing URL
                      </label>
                      <input
                        type="url"
                        value={draft.listing_url}
                        onChange={(e) =>
                          setDraft((p) =>
                            p ? { ...p, listing_url: e.target.value } : p
                          )
                        }
                        placeholder="https://www.realestate.com.au/..."
                        className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-4 gap-2.5">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Beds
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={draft.bedrooms}
                          onChange={(e) =>
                            setDraft((p) => (p ? { ...p, bedrooms: e.target.value } : p))
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Baths
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={draft.bathrooms}
                          onChange={(e) =>
                            setDraft((p) => (p ? { ...p, bathrooms: e.target.value } : p))
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Car
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={draft.parking}
                          onChange={(e) =>
                            setDraft((p) => (p ? { ...p, parking: e.target.value } : p))
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Size m²
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={draft.internal_sqm}
                          onChange={(e) =>
                            setDraft((p) =>
                              p ? { ...p, internal_sqm: e.target.value } : p
                            )
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Agent Name
                        </label>
                        <input
                          type="text"
                          value={draft.agent_name}
                          onChange={(e) =>
                            setDraft((p) => (p ? { ...p, agent_name: e.target.value } : p))
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Agent Phone
                        </label>
                        <input
                          type="tel"
                          value={draft.agent_phone}
                          onChange={(e) =>
                            setDraft((p) =>
                              p ? { ...p, agent_phone: e.target.value } : p
                            )
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 border-t border-stone-100 pt-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          PM Fee (% of rent)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="20"
                          step="0.5"
                          value={draft.management_fee_pct}
                          onChange={(e) =>
                            setDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    management_fee_pct: Math.max(
                                      0,
                                      Math.min(30, Number(e.target.value) || 0)
                                    ),
                                  }
                                : p
                            )
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Other Fees ($/yr)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={Math.round(draft.other_annual_fees)}
                          onChange={(e) =>
                            setDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    other_annual_fees: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  }
                                : p
                            )
                          }
                          className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70 px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* TAB 2: NOTES */
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E7E5E4] bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(NOTE_CATEGORY_CONFIG) as NoteCategory[]).map(
                      (cat) => {
                        const cfg = NOTE_CATEGORY_CONFIG[cat];
                        const active = noteCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setNoteCategory(cat)}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                              active
                                ? 'bg-teal-700 text-white'
                                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            {cfg.label}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[#E7E5E4] bg-[#F8F7F4] p-0.5 text-xs">
                    {['Me', 'Partner'].map((who) => (
                      <button
                        key={who}
                        type="button"
                        onClick={() => setNoteAuthor(who)}
                        className={`rounded-md px-2 py-0.5 font-medium transition cursor-pointer ${
                          noteAuthor === who
                            ? 'bg-white text-[#18181B] shadow-2xs'
                            : 'text-stone-500'
                        }`}
                      >
                        {who}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      handleAddNote();
                    }
                  }}
                  placeholder="Add notes from speaking with the agent or inspecting…"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/60 px-3 py-2.5 text-sm text-[#18181B] placeholder:text-stone-400 focus:border-teal-600 focus:bg-white focus:outline-none"
                />

                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-stone-400">
                    ⌘+Enter to post
                  </span>
                  <button
                    type="button"
                    disabled={postingNote || !noteContent.trim()}
                    onClick={handleAddNote}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    {postingNote ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Add Note
                  </button>
                </div>
              </div>

              {loadingNotes && notes.length === 0 ? (
                <div className="py-10 text-center text-xs text-stone-400">
                  Loading notes…
                </div>
              ) : notes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E7E5E4] bg-white/60 p-8 text-center text-xs text-stone-400">
                  No notes yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {notes.map((note) => {
                    const cfg =
                      NOTE_CATEGORY_CONFIG[note.category] ??
                      NOTE_CATEGORY_CONFIG.general;
                    const isEditing = editingNoteId === note.id;

                    return (
                      <div
                        key={note.id}
                        className="rounded-2xl border border-[#E7E5E4] bg-white p-4 shadow-xs"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cfg.bg} ${cfg.text}`}
                            >
                              {cfg.label}
                            </span>
                            {note.author && (
                              <span className="font-medium text-stone-600">
                                {note.author}
                              </span>
                            )}
                            <span className="text-stone-400">
                              {formatRelativeDate(note.created_at)}
                            </span>
                          </div>

                          {!isEditing && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditingContent(note.content);
                                  setEditingCategory(note.category);
                                }}
                                className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={savingNoteId === note.id}
                                onClick={() => handleDeleteNote(note.id)}
                                className="rounded p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              rows={3}
                              value={editingContent}
                              onChange={(e) => setEditingContent(e.target.value)}
                              className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-sm focus:outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingNoteId(null)}
                                className="rounded-lg px-2.5 py-1 text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingNoteId === note.id}
                                onClick={() => handleSaveEditNote(note.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap text-sm text-stone-700 leading-relaxed">
                            {note.content}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Unsaved Changes Bar */}
        {hasChanges && (
          <div className="border-t border-amber-200 bg-white px-5 py-3.5 shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-amber-800">
                Unsaved changes
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
