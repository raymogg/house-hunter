export type ApartmentSource = 'realestate' | 'manual';

export type ApartmentStatus =
  | 'considering'
  | 'inspected'
  | 'shortlisted'
  | 'offer_made'
  | 'passed';

export type NoteCategory = 'agent_call' | 'inspection' | 'strata' | 'general';

export type ImportStatus = 'scraped' | 'partial' | 'url_only' | 'parsed';

export interface FinancialMetrics {
  effective_price: number;
  gross_annual_rent: number;
  gross_monthly_rent: number;
  weekly_rent: number;
  monthly_body_corp: number;
  monthly_council_fees: number;
  monthly_other_fees: number;
  monthly_management_fee: number;
  total_monthly_fees: number;
  total_annual_fees: number;
  net_monthly_takehome: number;
  net_annual_takehome: number;
  net_yield_pct: number;
  fees_to_rent_pct: number;
  discount_vs_asking: number;
  discount_vs_asking_pct: number;
}

export interface Note {
  id: number;
  apartment_id: number;
  category: NoteCategory;
  author: string | null;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface Apartment {
  id: number;
  title: string;
  suburb: string | null;
  state: string | null;
  source: ApartmentSource;
  listing_url: string | null;
  image_url: string | null;
  property_type: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  parking: number | null;
  internal_sqm: number | null;
  status: ApartmentStatus;

  asking_price: number;
  asking_price_display: string | null;
  our_offer: number;
  estimated_rental_yield: number;
  body_corp_annual: number;
  council_fees_annual: number;
  other_annual_fees: number;
  management_fee_pct: number;

  agent_name: string | null;
  agent_phone: string | null;

  created_at: string;
  updated_at: string;

  metrics: FinancialMetrics;
  notes_count: number;
  notes: Note[];
}

export interface ApartmentInput {
  title: string;
  suburb?: string | null;
  state?: string | null;
  source: ApartmentSource;
  listing_url?: string | null;
  image_url?: string | null;
  property_type?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  parking?: number | null;
  internal_sqm?: number | null;
  status?: ApartmentStatus;

  asking_price: number;
  asking_price_display?: string | null;
  our_offer?: number | null;
  estimated_rental_yield: number;
  body_corp_annual: number;
  council_fees_annual: number;
  other_annual_fees?: number;
  management_fee_pct?: number;

  agent_name?: string | null;
  agent_phone?: string | null;
}

export type ApartmentPatch = Partial<ApartmentInput>;

export interface NoteInput {
  category: NoteCategory;
  author?: string | null;
  content: string;
}

export interface NotePatch {
  category?: NoteCategory;
  author?: string | null;
  content?: string;
}

export interface ImportPrefillData {
  title?: string | null;
  suburb?: string | null;
  state?: string | null;
  source?: ApartmentSource;
  listing_url?: string | null;
  image_url?: string | null;
  property_type?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  parking?: number | null;
  internal_sqm?: number | null;
  asking_price?: number | null;
  asking_price_display?: string | null;
  our_offer?: number | null;
  estimated_rental_yield?: number | null;
  weekly_rent_estimate?: number | null;
  body_corp_annual?: number | null;
  council_fees_annual?: number | null;
  other_annual_fees?: number | null;
  agent_name?: string | null;
  agent_phone?: string | null;
}

export interface ImportResponse {
  status: ImportStatus;
  message: string;
  extracted_fields: string[];
  data: ImportPrefillData;
}

export type SortOption =
  | 'best_value'
  | 'net_takehome_desc'
  | 'net_yield_desc'
  | 'gross_yield_desc'
  | 'offer_asc'
  | 'fees_asc'
  | 'discount_desc';

export const STATUS_CONFIG: Record<
  ApartmentStatus,
  { label: string; bg: string; text: string; dot: string; border: string }
> = {
  considering: {
    label: 'Considering',
    bg: 'bg-stone-100',
    text: 'text-stone-700',
    dot: 'bg-stone-400',
    border: 'border-stone-200',
  },
  inspected: {
    label: 'Inspected',
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    dot: 'bg-sky-500',
    border: 'border-sky-200',
  },
  shortlisted: {
    label: 'Shortlisted',
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    dot: 'bg-teal-600',
    border: 'border-teal-200',
  },
  offer_made: {
    label: 'Offer Made',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    dot: 'bg-amber-500',
    border: 'border-amber-200',
  },
  passed: {
    label: 'Passed',
    bg: 'bg-rose-50/70',
    text: 'text-rose-700',
    dot: 'bg-rose-400',
    border: 'border-rose-200/80',
  },
};

export const NOTE_CATEGORY_CONFIG: Record<
  NoteCategory,
  { label: string; bg: string; text: string; border: string }
> = {
  agent_call: {
    label: 'Agent Call',
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
  },
  inspection: {
    label: 'Inspection',
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    border: 'border-teal-200',
  },
  strata: {
    label: 'Strata / Docs',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
  },
  general: {
    label: 'General',
    bg: 'bg-stone-100',
    text: 'text-stone-700',
    border: 'border-stone-200',
  },
};

export const AU_STATES = ['VIC', 'NSW', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'] as const;
