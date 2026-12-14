import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ExternalLink,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { parseListingText } from '../api/client';
import {
  AU_STATES,
  type ApartmentInput,
  type ApartmentSource,
  type ImportResponse,
} from '../types';
import { calculateMetrics, formatAUD, formatPct } from '../utils/finance';

interface AddApartmentModalProps {
  open: boolean;
  initialSource: ApartmentSource;
  importResult: ImportResponse | null;
  onClose: () => void;
  onSubmit: (payload: ApartmentInput) => Promise<void>;
}

type FeePeriod = 'annual' | 'quarter';

export function AddApartmentModal({
  open,
  initialSource,
  importResult,
  onClose,
  onSubmit,
}: AddApartmentModalProps) {
  const [title, setTitle] = useState('');
  const [suburb, setSuburb] = useState('');
  const [state, setState] = useState('VIC');
  const [source, setSource] = useState<ApartmentSource>(initialSource);
  const [listingUrl, setListingUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [askingPriceDisplay, setAskingPriceDisplay] = useState('');

  const [bedrooms, setBedrooms] = useState<string>('2');
  const [bathrooms, setBathrooms] = useState<string>('1');
  const [parking, setParking] = useState<string>('1');
  const [internalSqm, setInternalSqm] = useState<string>('');

  const [askingPrice, setAskingPrice] = useState<string>('550000');
  const [ourOffer, setOurOffer] = useState<string>('550000');
  const [offerEdited, setOfferEdited] = useState(false);
  const [estimatedYield, setEstimatedYield] = useState<string>('5.2');

  const [bodyCorpPeriod, setBodyCorpPeriod] = useState<FeePeriod>('quarter');
  const [bodyCorpInput, setBodyCorpInput] = useState<string>('850');
  const [councilPeriod, setCouncilPeriod] = useState<FeePeriod>('annual');
  const [councilInput, setCouncilInput] = useState<string>('1400');

  const [agentName, setAgentName] = useState('');
  const [agentPhone, setAgentPhone] = useState('');

  const [showSmartPaste, setShowSmartPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydrate form when modal opens
  useEffect(() => {
    if (!open) return;
    setError(null);
    setParseFeedback(null);
    setPasteText('');

    if (importResult) {
      const d = importResult.data;
      setTitle(d.title ?? '');
      setSuburb(d.suburb ?? '');
      setState(d.state ?? 'VIC');
      setSource(d.source ?? 'realestate');
      setListingUrl(d.listing_url ?? '');
      setImageUrl(d.image_url ?? '');
      setAskingPriceDisplay(d.asking_price_display ?? '');
      setBedrooms(d.bedrooms != null ? String(d.bedrooms) : '');
      setBathrooms(d.bathrooms != null ? String(d.bathrooms) : '');
      setParking(d.parking != null ? String(d.parking) : '');
      setInternalSqm(d.internal_sqm != null ? String(d.internal_sqm) : '');

      const ask = d.asking_price && d.asking_price > 0 ? d.asking_price : 550000;
      const off = d.our_offer && d.our_offer > 0 ? d.our_offer : ask;
      setAskingPrice(d.asking_price ? String(Math.round(d.asking_price)) : '');
      setOurOffer(d.our_offer ? String(Math.round(d.our_offer)) : d.asking_price ? String(Math.round(d.asking_price)) : '');
      setOfferEdited(Boolean(d.our_offer && d.asking_price && d.our_offer !== d.asking_price));

      if (d.estimated_rental_yield) {
        setEstimatedYield(String(d.estimated_rental_yield));
      } else if (d.weekly_rent_estimate && off > 0) {
        const calcYield = ((d.weekly_rent_estimate * 52) / off) * 100;
        setEstimatedYield(calcYield.toFixed(2));
      } else {
        setEstimatedYield('5.2');
      }

      if (d.body_corp_annual != null && d.body_corp_annual > 0) {
        setBodyCorpPeriod('annual');
        setBodyCorpInput(String(Math.round(d.body_corp_annual)));
      } else {
        setBodyCorpPeriod('quarter');
        setBodyCorpInput('');
      }

      if (d.council_fees_annual != null && d.council_fees_annual > 0) {
        setCouncilPeriod('annual');
        setCouncilInput(String(Math.round(d.council_fees_annual)));
      } else {
        setCouncilPeriod('annual');
        setCouncilInput('');
      }

      setAgentName(d.agent_name ?? '');
      setAgentPhone(d.agent_phone ?? '');
      setShowSmartPaste(importResult.status === 'url_only' || importResult.status === 'partial');
    } else {
      setTitle('');
      setSuburb('');
      setState('VIC');
      setSource(initialSource);
      setListingUrl('');
      setImageUrl('');
      setAskingPriceDisplay('');
      setBedrooms('2');
      setBathrooms('1');
      setParking('1');
      setInternalSqm('');
      setAskingPrice('550000');
      setOurOffer('550000');
      setOfferEdited(false);
      setEstimatedYield('5.2');
      setBodyCorpPeriod('quarter');
      setBodyCorpInput('850');
      setCouncilPeriod('annual');
      setCouncilInput('1400');
      setAgentName('');
      setAgentPhone('');
      setShowSmartPaste(false);
    }
  }, [open, initialSource, importResult]);

  // Escape key to close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const bodyCorpAnnual = useMemo(() => {
    const val = parseFloat(bodyCorpInput) || 0;
    return bodyCorpPeriod === 'quarter' ? val * 4 : val;
  }, [bodyCorpInput, bodyCorpPeriod]);

  const councilAnnual = useMemo(() => {
    const val = parseFloat(councilInput) || 0;
    return councilPeriod === 'quarter' ? val * 4 : val;
  }, [councilInput, councilPeriod]);

  const previewMetrics = useMemo(
    () =>
      calculateMetrics({
        asking_price: parseFloat(askingPrice) || 0,
        our_offer: parseFloat(ourOffer) || parseFloat(askingPrice) || 0,
        estimated_rental_yield: parseFloat(estimatedYield) || 0,
        body_corp_annual: bodyCorpAnnual,
        council_fees_annual: councilAnnual,
      }),
    [askingPrice, ourOffer, estimatedYield, bodyCorpAnnual, councilAnnual]
  );

  if (!open) return null;

  const handleAskingChange = (value: string) => {
    setAskingPrice(value);
    if (!offerEdited) {
      setOurOffer(value);
    }
  };

  const handleToggleBodyCorpPeriod = (next: FeePeriod) => {
    if (next === bodyCorpPeriod) return;
    const current = parseFloat(bodyCorpInput);
    if (!Number.isNaN(current) && current > 0) {
      const converted = next === 'annual' ? current * 4 : current / 4;
      setBodyCorpInput(String(Math.round(converted)));
    }
    setBodyCorpPeriod(next);
  };

  const handleToggleCouncilPeriod = (next: FeePeriod) => {
    if (next === councilPeriod) return;
    const current = parseFloat(councilInput);
    if (!Number.isNaN(current) && current > 0) {
      const converted = next === 'annual' ? current * 4 : current / 4;
      setCouncilInput(String(Math.round(converted)));
    }
    setCouncilPeriod(next);
  };

  const handleSmartParse = async () => {
    if (!pasteText.trim()) return;
    setParsing(true);
    setParseFeedback(null);
    try {
      const res = await parseListingText(pasteText, listingUrl || undefined);
      const d = res.data;
      if (d.title && !title) setTitle(d.title);
      if (d.suburb) setSuburb(d.suburb);
      if (d.state) setState(d.state);
      if (d.bedrooms != null) setBedrooms(String(d.bedrooms));
      if (d.bathrooms != null) setBathrooms(String(d.bathrooms));
      if (d.parking != null) setParking(String(d.parking));
      if (d.internal_sqm != null) setInternalSqm(String(d.internal_sqm));
      if (d.asking_price != null && d.asking_price > 0) {
        setAskingPrice(String(Math.round(d.asking_price)));
        if (!offerEdited) setOurOffer(String(Math.round(d.asking_price)));
      }
      if (d.asking_price_display) setAskingPriceDisplay(d.asking_price_display);
      if (d.estimated_rental_yield != null) {
        setEstimatedYield(String(d.estimated_rental_yield));
      } else if (d.weekly_rent_estimate && (d.asking_price || parseFloat(askingPrice))) {
        const base = d.asking_price || parseFloat(askingPrice);
        if (base > 0) {
          setEstimatedYield((((d.weekly_rent_estimate * 52) / base) * 100).toFixed(2));
        }
      }
      if (d.body_corp_annual != null && d.body_corp_annual > 0) {
        setBodyCorpPeriod('annual');
        setBodyCorpInput(String(Math.round(d.body_corp_annual)));
      }
      if (d.council_fees_annual != null && d.council_fees_annual > 0) {
        setCouncilPeriod('annual');
        setCouncilInput(String(Math.round(d.council_fees_annual)));
      }
      if (d.agent_name) setAgentName(d.agent_name);
      if (d.agent_phone) setAgentPhone(d.agent_phone);

      const count = res.extracted_fields?.length ?? 0;
      setParseFeedback(
        count > 0
          ? `Extracted ${count} fields (${res.extracted_fields.join(', ')}). Review below before saving.`
          : res.message || 'Parsed text — fill in any missing details below.'
      );
    } catch (err) {
      setParseFeedback(
        err instanceof Error ? err.message : 'Could not parse pasted text.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a property title or street address.');
      return;
    }

    const askNum = parseFloat(askingPrice) || 0;
    const offerNum = parseFloat(ourOffer) || askNum;
    const yieldNum = parseFloat(estimatedYield) || 0;

    if (askNum <= 0 && offerNum <= 0) {
      setError('Please enter an asking price or offer price.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        suburb: suburb.trim() || null,
        state: state || null,
        source,
        listing_url: listingUrl.trim() || null,
        image_url: imageUrl.trim() || null,
        asking_price_display: askingPriceDisplay.trim() || null,
        bedrooms: bedrooms !== '' ? parseInt(bedrooms, 10) : null,
        bathrooms: bathrooms !== '' ? parseInt(bathrooms, 10) : null,
        parking: parking !== '' ? parseInt(parking, 10) : null,
        internal_sqm: internalSqm !== '' ? parseInt(internalSqm, 10) : null,
        asking_price: askNum,
        our_offer: offerNum,
        estimated_rental_yield: yieldNum,
        body_corp_annual: Math.round(bodyCorpAnnual),
        council_fees_annual: Math.round(councilAnnual),
        other_annual_fees: 0,
        management_fee_pct: 0,
        agent_name: agentName.trim() || null,
        agent_phone: agentPhone.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save apartment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-3 sm:p-6 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7E5E4] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E5E4] px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-bold text-[#18181B]">
              {importResult
                ? 'Review Imported Listing'
                : source === 'realestate'
                ? 'Add realestate.com.au Listing'
                : 'Add Off-Market Apartment'}
            </h2>
            <p className="text-xs text-stone-500">
              You can adjust offer price, yield, and fees anytime with the live simulator.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <form id="add-apartment-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-5">
          {/* Import Status Banner */}
          {importResult && (
            <div
              className={`rounded-xl border p-3.5 text-sm ${
                importResult.status === 'scraped'
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-amber-200 bg-amber-50/80 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {importResult.status === 'scraped' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div className="flex-1 space-y-1">
                  <p className="font-medium leading-snug">{importResult.message}</p>
                  {importResult.extracted_fields.length > 0 && (
                    <p className="text-xs opacity-80">
                      Prefilled: {importResult.extracted_fields.join(', ')}
                    </p>
                  )}
                </div>
                {listingUrl && (
                  <a
                    href={listingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 text-xs font-medium text-stone-700 ring-1 ring-stone-200 hover:bg-white shrink-0"
                  >
                    Open
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Smart Paste Box */}
          <div className="rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/70">
            <button
              type="button"
              onClick={() => setShowSmartPaste((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-stone-700 hover:text-[#18181B] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <ClipboardPaste className="h-4 w-4 text-teal-700" />
                Smart Paste from Listing or Agent Email
              </span>
              {showSmartPaste ? (
                <ChevronUp className="h-4 w-4 text-stone-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-stone-400" />
              )}
            </button>

            {showSmartPaste && (
              <div className="border-t border-[#E7E5E4] p-3.5 space-y-2.5">
                <p className="text-xs text-stone-500">
                  Copy text from the listing page or agent email (price, beds, strata/body corp,
                  council rates, rental estimate) and we&apos;ll extract the numbers automatically.
                </p>
                <textarea
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="e.g. $585,000 | 2 bed 1 bath 1 car | Body corp $920/qtr | Council rates $1,450 p.a. | Est. rent $580/wk"
                  className="w-full rounded-lg border border-[#E7E5E4] bg-white p-2.5 text-xs text-[#18181B] placeholder:text-stone-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSmartParse}
                    disabled={parsing || !pasteText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    {parsing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Extract Details
                  </button>
                  {parseFeedback && (
                    <span className="text-xs font-medium text-teal-800">{parseFeedback}</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Source & Property Identity */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Property Details
              </h3>
              <div className="inline-flex rounded-lg border border-[#E7E5E4] bg-[#F8F7F4] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSource('realestate')}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    source === 'realestate'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  realestate.com.au
                </button>
                <button
                  type="button"
                  onClick={() => setSource('manual')}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    source === 'manual'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  Off-Market
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-12">
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Address / Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 402/18 Chapel Street"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="mb-1 block text-xs font-medium text-stone-700">Suburb</label>
                <input
                  type="text"
                  value={suburb}
                  onChange={(e) => setSuburb(e.target.value)}
                  placeholder="e.g. South Yarra"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-stone-700">State</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                >
                  {AU_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Listing URL (optional)
                </label>
                <input
                  type="url"
                  value={listingUrl}
                  onChange={(e) => setListingUrl(e.target.value)}
                  placeholder="https://realestate.com.au/..."
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div className="grid grid-cols-4 gap-2 sm:col-span-12">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">Beds</label>
                  <input
                    type="number"
                    min="0"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E5E4] bg-white px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">Baths</label>
                  <input
                    type="number"
                    min="0"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E5E4] bg-white px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">Parking</label>
                  <input
                    type="number"
                    min="0"
                    value={parking}
                    onChange={(e) => setParking(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E5E4] bg-white px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">Size (m²)</label>
                  <input
                    type="number"
                    min="0"
                    value={internalSqm}
                    onChange={(e) => setInternalSqm(e.target.value)}
                    placeholder="72"
                    className="w-full rounded-xl border border-[#E7E5E4] bg-white px-2.5 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Financials & Fees */}
          <div className="space-y-3 border-t border-[#E7E5E4] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Pricing, Yield &amp; Ongoing Fees
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Asking Price ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={askingPrice}
                  onChange={(e) => handleAskingChange(e.target.value)}
                  placeholder="550000"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm font-medium tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
                {askingPriceDisplay && (
                  <p className="mt-0.5 truncate text-[11px] text-stone-400">
                    Listed: {askingPriceDisplay}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Our Target Offer ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={ourOffer}
                  onChange={(e) => {
                    setOurOffer(e.target.value);
                    setOfferEdited(true);
                  }}
                  placeholder="530000"
                  className="w-full rounded-xl border border-teal-200 bg-teal-50/25 px-3 py-2 text-sm font-semibold text-teal-950 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Est. Gross Yield (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  step="0.05"
                  value={estimatedYield}
                  onChange={(e) => setEstimatedYield(e.target.value)}
                  placeholder="5.2"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm font-medium tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
                <p className="mt-0.5 text-[11px] text-stone-500 tabular-nums">
                  ≈ {formatAUD(previewMetrics.weekly_rent)} / wk gross
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Body Corp with /quarter vs /year toggle */}
              <div className="rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/50 p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-stone-700">
                    Body Corp / Strata ($)
                  </label>
                  <div className="inline-flex rounded-md border border-[#E7E5E4] bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleToggleBodyCorpPeriod('quarter')}
                      className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                        bodyCorpPeriod === 'quarter'
                          ? 'bg-teal-700 text-white'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      / qtr
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleBodyCorpPeriod('annual')}
                      className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                        bodyCorpPeriod === 'annual'
                          ? 'bg-teal-700 text-white'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      / year
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  min="0"
                  value={bodyCorpInput}
                  onChange={(e) => setBodyCorpInput(e.target.value)}
                  placeholder={bodyCorpPeriod === 'quarter' ? '850' : '3400'}
                  className="w-full rounded-lg border border-[#E7E5E4] bg-white px-3 py-1.5 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
                <p className="mt-1 text-[11px] text-stone-500 tabular-nums">
                  {formatAUD(bodyCorpAnnual)}/yr · {formatAUD(bodyCorpAnnual / 12)}/mo
                </p>
              </div>

              {/* Council Rates with /quarter vs /year toggle */}
              <div className="rounded-xl border border-[#E7E5E4] bg-[#F8F7F4]/50 p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-stone-700">
                    Council Rates ($)
                  </label>
                  <div className="inline-flex rounded-md border border-[#E7E5E4] bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleToggleCouncilPeriod('quarter')}
                      className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                        councilPeriod === 'quarter'
                          ? 'bg-teal-700 text-white'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      / qtr
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCouncilPeriod('annual')}
                      className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                        councilPeriod === 'annual'
                          ? 'bg-teal-700 text-white'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      / year
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  min="0"
                  value={councilInput}
                  onChange={(e) => setCouncilInput(e.target.value)}
                  placeholder={councilPeriod === 'quarter' ? '350' : '1400'}
                  className="w-full rounded-lg border border-[#E7E5E4] bg-white px-3 py-1.5 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
                <p className="mt-1 text-[11px] text-stone-500 tabular-nums">
                  {formatAUD(councilAnnual)}/yr · {formatAUD(councilAnnual / 12)}/mo
                </p>
              </div>
            </div>
          </div>

          {/* Agent Contact */}
          <div className="space-y-3 border-t border-[#E7E5E4] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Agent Contact (Optional)
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Agent Name</label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="e.g. Sarah Mitchell"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Agent Phone</label>
                <input
                  type="tel"
                  value={agentPhone}
                  onChange={(e) => setAgentPhone(e.target.value)}
                  placeholder="e.g. 0412 345 678"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
        </form>

        {/* Live Mini-Preview & Footer */}
        <div className="border-t border-[#E7E5E4] bg-[#F8F7F4] px-5 py-3.5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div>
                <span className="block text-[11px] font-medium uppercase tracking-wider text-stone-500">
                  Est. Net Take-Home
                </span>
                <span
                  className={`text-xl font-bold tabular-nums ${
                    previewMetrics.net_monthly_takehome >= 0
                      ? 'text-teal-800'
                      : 'text-rose-600'
                  }`}
                >
                  {formatAUD(previewMetrics.net_monthly_takehome)}
                  <span className="text-xs font-medium text-stone-500"> / mo</span>
                </span>
              </div>
              <div className="h-8 w-px bg-[#E7E5E4]" />
              <div className="text-xs text-stone-600 tabular-nums space-y-0.5">
                <div>
                  Net Yield:{' '}
                  <span className="font-semibold text-[#18181B]">
                    {formatPct(previewMetrics.net_yield_pct)}
                  </span>
                </div>
                <div>
                  Fees:{' '}
                  <span className="font-medium text-stone-800">
                    {formatAUD(previewMetrics.total_monthly_fees)}/mo
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E7E5E4] bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-apartment-form"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Apartment
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
