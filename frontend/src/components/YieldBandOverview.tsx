import { useMemo } from 'react';
import type { Apartment } from '../types';
import {
  calculateYieldBands,
  formatAUD,
  formatPct,
  type YieldBands,
} from '../utils/finance';

interface YieldBandOverviewProps {
  apartments: Apartment[];
  selectedId: number | null;
  onSelect: (apt: Apartment) => void;
}

interface RowData {
  apartment: Apartment;
  bands: YieldBands;
}

export function YieldBandOverview({
  apartments,
  selectedId,
  onSelect,
}: YieldBandOverviewProps) {
  const rows = useMemo<RowData[]>(() => {
    return apartments.map((apartment) => ({
      apartment,
      bands: calculateYieldBands({
        asking_price: apartment.asking_price,
        our_offer: apartment.our_offer,
        estimated_rental_yield: apartment.estimated_rental_yield,
        body_corp_annual: apartment.body_corp_annual,
        council_fees_annual: apartment.council_fees_annual,
        other_annual_fees: apartment.other_annual_fees,
        management_fee_pct: apartment.management_fee_pct,
      }),
    }));
  }, [apartments]);

  if (rows.length === 0) return null;

  const allValues = rows.flatMap((r) => [
    r.bands.low.net_yield_pct,
    r.bands.high.net_yield_pct,
  ]);
  const rawMin = Math.min(...allValues, 0);
  const rawMax = Math.max(...allValues, 6);
  const minAxis = Math.floor(Math.min(0, rawMin));
  const maxAxis = Math.ceil(rawMax + 0.5);
  const span = Math.max(1, maxAxis - minAxis);

  const toPct = (val: number) =>
    Math.max(0, Math.min(100, ((val - minAxis) / span) * 100));

  // Build 4-5 clean axis ticks
  const step = span <= 5 ? 1 : span <= 10 ? 2 : 3;
  const ticks: number[] = [];
  for (let v = minAxis; v <= maxAxis; v += step) {
    ticks.push(v);
  }
  if (ticks[ticks.length - 1] < maxAxis) {
    ticks.push(maxAxis);
  }

  return (
    <section className="rounded-2xl border border-[#E7E5E4] bg-white p-5 sm:p-6 shadow-xs">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#18181B]">
            Estimated Net Yield
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Band shows negotiating price ±15% and rent ±10% · click any apartment to adjust or add notes
          </p>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-stone-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-6 rounded-full bg-teal-200/90" />
            Range (±15% price, ±10% rent)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-700" />
            Your estimate
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        {rows.map(({ apartment, bands }) => {
          const isSelected = apartment.id === selectedId;
          const isPassed = apartment.status === 'passed';
          const left = toPct(bands.low.net_yield_pct);
          const right = toPct(bands.high.net_yield_pct);
          const dot = toPct(bands.base.net_yield_pct);
          const width = Math.max(1.5, right - left);

          return (
            <button
              key={apartment.id}
              type="button"
              onClick={() => onSelect(apartment)}
              className={`group grid w-full grid-cols-1 items-center gap-2 rounded-xl px-3 py-2.5 text-left transition sm:grid-cols-[minmax(160px,240px)_1fr_175px] sm:gap-4 cursor-pointer ${
                isSelected
                  ? 'bg-teal-50/70 ring-1 ring-teal-200'
                  : 'hover:bg-[#F8F7F4]'
              } ${isPassed ? 'opacity-50' : ''}`}
            >
              {/* Property Name */}
              <div className="min-w-0">
                <span className="block truncate text-sm font-semibold text-[#18181B] group-hover:text-teal-800">
                  {apartment.title}
                </span>
              </div>

              {/* Horizontal Yield Band Track */}
              <div className="relative h-6 flex items-center">
                {/* Base line */}
                <div className="h-1 w-full rounded-full bg-stone-100" />

                {/* Vertical subtle grid lines */}
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="pointer-events-none absolute top-1 bottom-1 w-px bg-stone-200/60"
                    style={{ left: `${toPct(t)}%` }}
                  />
                ))}

                {/* Range bar */}
                <div
                  className={`absolute h-2.5 rounded-full transition-all duration-200 ${
                    isPassed
                      ? 'bg-stone-300'
                      : bands.base.net_yield_pct < 0
                      ? 'bg-rose-200'
                      : 'bg-teal-200/90 group-hover:bg-teal-300/80'
                  }`}
                  style={{ left: `${left}%`, width: `${width}%` }}
                />

                {/* Base estimate dot */}
                <div
                  className={`absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-white shadow-xs transition-transform duration-150 group-hover:scale-115 ${
                    isPassed
                      ? 'bg-stone-500'
                      : bands.base.net_yield_pct < 0
                      ? 'bg-rose-600'
                      : 'bg-teal-700'
                  }`}
                  style={{ left: `${dot}%` }}
                />
              </div>

              {/* Numeric Summary */}
              <div className="flex items-baseline justify-between gap-2 sm:justify-end tabular-nums">
                <div className="text-right">
                  <span
                    className={`text-sm font-bold ${
                      bands.base.net_yield_pct >= 0
                        ? 'text-teal-800'
                        : 'text-rose-600'
                    }`}
                  >
                    {formatPct(bands.base.net_yield_pct, 1)}
                  </span>
                  <span className="ml-1.5 text-xs text-stone-400">
                    ({formatPct(bands.low.net_yield_pct, 1)}–
                    {formatPct(bands.high.net_yield_pct, 1)})
                  </span>
                </div>
                <span className="text-xs font-medium text-stone-500 sm:hidden">
                  {formatAUD(bands.base.net_monthly_takehome)}/mo
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Clean Scale Labels */}
      <div className="mt-2 hidden sm:grid sm:grid-cols-[minmax(160px,240px)_1fr_175px] sm:gap-4 px-3">
        <div />
        <div className="relative h-4 text-[10px] font-medium text-stone-400 tabular-nums">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2"
              style={{ left: `${toPct(t)}%` }}
            >
              {t}%
            </span>
          ))}
        </div>
        <div />
      </div>
    </section>
  );
}
