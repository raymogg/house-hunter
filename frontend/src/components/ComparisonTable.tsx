import { ExternalLink, MessageSquare } from 'lucide-react';
import { STATUS_CONFIG, type Apartment } from '../types';
import {
  calculateYieldBands,
  formatAUD,
  formatAUDCompact,
  formatPct,
} from '../utils/finance';

interface ComparisonTableProps {
  apartments: Apartment[];
  selectedId: number | null;
  onSelect: (apt: Apartment) => void;
}

export function ComparisonTable({
  apartments,
  selectedId,
  onSelect,
}: ComparisonTableProps) {
  if (apartments.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E7E5E4] bg-white p-10 text-center text-sm text-stone-500">
        No apartments match your search.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#E7E5E4] bg-white shadow-xs overflow-hidden">
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E7E5E4] bg-[#F8F7F4]/70 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              <th className="py-3 pl-5 pr-3">Apartment</th>
              <th className="px-3 py-3 text-right">Offer (±15%)</th>
              <th className="px-3 py-3 text-right">Rent (±10%)</th>
              <th className="px-3 py-3 text-right">Fees / mo</th>
              <th className="px-3 py-3 text-right">Net / mo</th>
              <th className="py-3 pl-3 pr-5 text-right">Net Yield</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E4]/70 text-sm">
            {apartments.map((apt) => {
              const isSelected = apt.id === selectedId;
              const isPassed = apt.status === 'passed';
              const statusCfg = STATUS_CONFIG[apt.status] ?? STATUS_CONFIG.considering;
              const bands = calculateYieldBands({
                asking_price: apt.asking_price,
                our_offer: apt.our_offer,
                estimated_rental_yield: apt.estimated_rental_yield,
                body_corp_annual: apt.body_corp_annual,
                council_fees_annual: apt.council_fees_annual,
                other_annual_fees: apt.other_annual_fees,
                management_fee_pct: apt.management_fee_pct,
              });

              return (
                <tr
                  key={apt.id}
                  onClick={() => onSelect(apt)}
                  className={`group transition cursor-pointer ${
                    isSelected
                      ? 'bg-teal-50/60'
                      : isPassed
                      ? 'bg-stone-50/40 opacity-55 hover:opacity-90'
                      : 'hover:bg-[#F8F7F4]/80'
                  }`}
                >
                  {/* Apartment Name & Minimal Meta */}
                  <td className="py-3.5 pl-5 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#18181B] group-hover:text-teal-800">
                        {apt.title}
                      </span>
                      {apt.listing_url && (
                        <a
                          href={apt.listing_url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Open listing"
                          className="text-stone-400 hover:text-teal-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2.5 text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-1.5 w-1.5 rounded-full ${statusCfg.dot}`} />
                        {statusCfg.label}
                      </span>
                      {apt.notes_count > 0 && (
                        <span className="inline-flex items-center gap-1 text-stone-400 tabular-nums">
                          <MessageSquare className="h-3 w-3" />
                          {apt.notes_count}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Offer Price & ±15% band */}
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="font-semibold text-[#18181B]">
                      {formatAUD(bands.base.price)}
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      {formatAUDCompact(bands.high.price)} – {formatAUDCompact(bands.low.price)}
                    </div>
                  </td>

                  {/* Rent & ±10% band */}
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="font-medium text-[#18181B]">
                      {formatAUD(bands.base.weekly_rent)}/wk
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      {formatAUD(bands.low.weekly_rent)} – {formatAUD(bands.high.weekly_rent)}
                    </div>
                  </td>

                  {/* Monthly Fees */}
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="font-medium text-stone-700">
                      {formatAUD(apt.metrics.total_monthly_fees)}
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      BC {formatAUD(apt.metrics.monthly_body_corp)} · Council{' '}
                      {formatAUD(apt.metrics.monthly_council_fees)}
                    </div>
                  </td>

                  {/* Net / month + band */}
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div
                      className={`font-bold ${
                        bands.base.net_monthly_takehome >= 0
                          ? 'text-teal-800'
                          : 'text-rose-600'
                      }`}
                    >
                      {formatAUD(bands.base.net_monthly_takehome)}
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      {formatAUD(bands.low.net_monthly_takehome)} –{' '}
                      {formatAUD(bands.high.net_monthly_takehome)}
                    </div>
                  </td>

                  {/* Net Yield + band */}
                  <td className="py-3.5 pl-3 pr-5 text-right tabular-nums">
                    <div
                      className={`font-bold ${
                        bands.base.net_yield_pct >= 0
                          ? 'text-[#18181B]'
                          : 'text-rose-600'
                      }`}
                    >
                      {formatPct(bands.base.net_yield_pct, 2)}
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      {formatPct(bands.low.net_yield_pct, 1)} –{' '}
                      {formatPct(bands.high.net_yield_pct, 1)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-[#E7E5E4]/80 md:hidden">
        {apartments.map((apt) => {
          const isSelected = apt.id === selectedId;
          const isPassed = apt.status === 'passed';
          const bands = calculateYieldBands({
            asking_price: apt.asking_price,
            our_offer: apt.our_offer,
            estimated_rental_yield: apt.estimated_rental_yield,
            body_corp_annual: apt.body_corp_annual,
            council_fees_annual: apt.council_fees_annual,
            other_annual_fees: apt.other_annual_fees,
            management_fee_pct: apt.management_fee_pct,
          });

          return (
            <div
              key={apt.id}
              onClick={() => onSelect(apt)}
              className={`p-4 transition cursor-pointer ${
                isSelected ? 'bg-teal-50/50' : ''
              } ${isPassed ? 'opacity-55' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-[#18181B]">
                    {apt.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-stone-500 tabular-nums">
                    Offer {formatAUD(bands.base.price)} · Rent {formatAUD(bands.base.weekly_rent)}/wk
                  </p>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-sm font-bold text-teal-800">
                    {formatPct(bands.base.net_yield_pct, 1)}
                  </div>
                  <div className="text-[11px] text-stone-400">
                    {formatPct(bands.low.net_yield_pct, 1)}–{formatPct(bands.high.net_yield_pct, 1)}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs text-stone-500 tabular-nums">
                <span>Fees {formatAUD(apt.metrics.total_monthly_fees)}/mo</span>
                <span>
                  Net <strong className="text-[#18181B]">{formatAUD(bands.base.net_monthly_takehome)}/mo</strong>{' '}
                  <span className="text-stone-400">
                    ({formatAUD(bands.low.net_monthly_takehome)}–{formatAUD(bands.high.net_monthly_takehome)})
                  </span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
