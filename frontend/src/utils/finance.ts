import type { Apartment, FinancialMetrics } from '../types';

export interface MetricsInput {
  asking_price: number;
  our_offer: number;
  estimated_rental_yield?: number;
  weekly_rent?: number;
  body_corp_annual: number;
  council_fees_annual: number;
  other_annual_fees?: number;
  management_fee_pct?: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function weeklyRentToYieldPct(
  weeklyRent: number,
  effectivePrice: number
): number {
  const rent = Math.max(0, Number(weeklyRent) || 0);
  const price = Math.max(0, Number(effectivePrice) || 0);
  if (price <= 0) return 0;
  return Math.min(100, Math.round(((rent * 52) / price) * 1000000) / 10000);
}

/**
 * Exact mirror of backend/app/calculations.py `calculate_metrics`
 * so slider & input tweaks update with 0ms lag before saving.
 * When `weekly_rent` is provided, rent stays fixed while offer price changes.
 */
export function calculateMetrics(input: MetricsInput): FinancialMetrics {
  const asking = Math.max(0, Number(input.asking_price) || 0);
  const offer = Math.max(0, Number(input.our_offer) || 0);
  const rentalYield = Math.max(0, Number(input.estimated_rental_yield) || 0);
  const bodyCorp = Math.max(0, Number(input.body_corp_annual) || 0);
  const council = Math.max(0, Number(input.council_fees_annual) || 0);
  const otherFees = Math.max(0, Number(input.other_annual_fees) || 0);
  const mgmtPct = Math.max(0, Number(input.management_fee_pct) || 0);

  const effectivePrice = offer > 0 ? offer : asking;

  const grossAnnualRent =
    input.weekly_rent !== undefined
      ? Math.max(0, Number(input.weekly_rent) || 0) * 52
      : effectivePrice * (rentalYield / 100);
  const grossMonthlyRent = grossAnnualRent / 12;
  const weeklyRent = grossAnnualRent / 52;

  const monthlyBodyCorp = bodyCorp / 12;
  const monthlyCouncil = council / 12;
  const monthlyOther = otherFees / 12;
  const monthlyMgmt = grossMonthlyRent * (mgmtPct / 100);

  const totalMonthlyFees =
    monthlyBodyCorp + monthlyCouncil + monthlyOther + monthlyMgmt;
  const totalAnnualFees = totalMonthlyFees * 12;

  const netMonthlyTakehome = grossMonthlyRent - totalMonthlyFees;
  const netAnnualTakehome = netMonthlyTakehome * 12;

  const netYieldPct =
    effectivePrice > 0 ? (netAnnualTakehome / effectivePrice) * 100 : 0;
  const feesToRentPct =
    grossMonthlyRent > 0 ? (totalMonthlyFees / grossMonthlyRent) * 100 : 0;

  let discountVsAsking = 0;
  let discountVsAskingPct = 0;
  if (asking > 0 && offer > 0) {
    discountVsAsking = asking - offer;
    discountVsAskingPct = ((asking - offer) / asking) * 100;
  }

  return {
    effective_price: round2(effectivePrice),
    gross_annual_rent: round2(grossAnnualRent),
    gross_monthly_rent: round2(grossMonthlyRent),
    weekly_rent: round2(weeklyRent),
    monthly_body_corp: round2(monthlyBodyCorp),
    monthly_council_fees: round2(monthlyCouncil),
    monthly_other_fees: round2(monthlyOther),
    monthly_management_fee: round2(monthlyMgmt),
    total_monthly_fees: round2(totalMonthlyFees),
    total_annual_fees: round2(totalAnnualFees),
    net_monthly_takehome: round2(netMonthlyTakehome),
    net_annual_takehome: round2(netAnnualTakehome),
    net_yield_pct: round2(netYieldPct),
    fees_to_rent_pct: round2(feesToRentPct),
    discount_vs_asking: round2(discountVsAsking),
    discount_vs_asking_pct: round2(discountVsAskingPct),
  };
}

export interface BandScenario {
  price: number;
  weekly_rent: number;
  gross_monthly_rent: number;
  gross_yield_pct: number;
  net_monthly_takehome: number;
  net_yield_pct: number;
}

export interface YieldBands {
  low: BandScenario;  // Price +15%, Rent -10%
  base: BandScenario; // Your entered price & rent
  high: BandScenario; // Price -15%, Rent +10%
}

/**
 * Calculates sensitivity bounds assuming:
 * - Price negotiated ±15%
 * - Rent achieved ±10%
 */
export function calculateYieldBands(input: MetricsInput): YieldBands {
  const baseMetrics = calculateMetrics(input);
  const basePrice = baseMetrics.effective_price;
  const baseAnnualRent = baseMetrics.gross_annual_rent;
  const fixedAnnualFees =
    Math.max(0, Number(input.body_corp_annual) || 0) +
    Math.max(0, Number(input.council_fees_annual) || 0) +
    Math.max(0, Number(input.other_annual_fees) || 0);
  const mgmtRatio = Math.max(0, Number(input.management_fee_pct) || 0) / 100;

  const makeScenario = (price: number, annualRent: number): BandScenario => {
    const grossMonthly = annualRent / 12;
    const weekly = annualRent / 52;
    const annualFees = fixedAnnualFees + annualRent * mgmtRatio;
    const netAnnual = annualRent - annualFees;
    const netMonthly = netAnnual / 12;
    const grossYield = price > 0 ? (annualRent / price) * 100 : 0;
    const netYield = price > 0 ? (netAnnual / price) * 100 : 0;

    return {
      price: round2(price),
      weekly_rent: round2(weekly),
      gross_monthly_rent: round2(grossMonthly),
      gross_yield_pct: round2(grossYield),
      net_monthly_takehome: round2(netMonthly),
      net_yield_pct: round2(netYield),
    };
  };

  return {
    low: makeScenario(basePrice * 1.15, baseAnnualRent * 0.9),
    base: makeScenario(basePrice, baseAnnualRent),
    high: makeScenario(basePrice * 0.85, baseAnnualRent * 1.1),
  };
}

export function formatAUD(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    maximumFractionDigits: 0,
  }).format(abs);
  if (amount < 0) return `-${formatted}`;
  if (showSign && amount > 0) return `+${formatted}`;
  return formatted;
}

export function formatAUDMonthly(amount: number, showSign = false): string {
  return formatAUD(amount, showSign);
}

export function formatAUDCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}m`;
  }
  if (abs >= 1_000) {
    return `${sign}$${Math.round(abs / 1_000)}k`;
  }
  return formatAUD(amount);
}

export function formatPct(pct: number, decimals = 2, showSign = false): string {
  const value = Number.isFinite(pct) ? pct : 0;
  const sign = showSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function normalize(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  if (max <= min) return 0.5;
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

/**
 * Computes a 0-100 composite "Best Value" score combining:
 * - 45% Net Yield % (capital efficiency)
 * - 35% Net Monthly Take-Home $ (absolute cashflow)
 * - 20% Fee Efficiency (lower fees-to-rent ratio scores higher)
 */
export function computeValueScore(
  apt: Apartment,
  allApts: Apartment[]
): number {
  const pool = allApts.length > 0 ? allApts : [apt];
  const yields = pool.map((a) => a.metrics.net_yield_pct);
  const takehomes = pool.map((a) => a.metrics.net_monthly_takehome);
  const efficiencies = pool.map((a) =>
    Math.max(0, 100 - a.metrics.fees_to_rent_pct)
  );

  const yieldNorm = normalize(
    apt.metrics.net_yield_pct,
    Math.min(...yields),
    Math.max(...yields)
  );
  const takehomeNorm = normalize(
    apt.metrics.net_monthly_takehome,
    Math.min(...takehomes),
    Math.max(...takehomes)
  );
  const effNorm = normalize(
    Math.max(0, 100 - apt.metrics.fees_to_rent_pct),
    Math.min(...efficiencies),
    Math.max(...efficiencies)
  );

  const score = (yieldNorm * 0.45 + takehomeNorm * 0.35 + effNorm * 0.2) * 100;
  return Math.round(score);
}
