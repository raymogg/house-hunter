from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ApartmentSource = Literal["realestate", "manual"]
ApartmentStatus = Literal[
    "considering", "inspected", "shortlisted", "offer_made", "passed"
]
NoteCategory = Literal["agent_call", "inspection", "strata", "general"]
ImportStatus = Literal["scraped", "partial", "url_only", "parsed"]


class NoteCreate(BaseModel):
    category: NoteCategory = "general"
    author: str | None = Field(default=None, max_length=80)
    content: str = Field(..., min_length=1)


class NoteUpdate(BaseModel):
    category: NoteCategory | None = None
    author: str | None = Field(default=None, max_length=80)
    content: str | None = Field(default=None, min_length=1)


class NoteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    apartment_id: int
    category: str
    author: str | None = None
    content: str
    created_at: datetime
    updated_at: datetime


class FinancialMetrics(BaseModel):
    effective_price: float
    gross_annual_rent: float
    gross_monthly_rent: float
    weekly_rent: float
    monthly_body_corp: float
    monthly_council_fees: float
    monthly_other_fees: float
    monthly_management_fee: float
    total_monthly_fees: float
    total_annual_fees: float
    net_monthly_takehome: float
    net_annual_takehome: float
    net_yield_pct: float
    fees_to_rent_pct: float
    discount_vs_asking: float
    discount_vs_asking_pct: float


class ApartmentCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    suburb: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=20)
    source: ApartmentSource = "manual"
    listing_url: str | None = None
    image_url: str | None = None
    property_type: str | None = Field(default="Apartment", max_length=60)
    bedrooms: int | None = Field(default=None, ge=0)
    bathrooms: int | None = Field(default=None, ge=0)
    parking: int | None = Field(default=None, ge=0)
    internal_sqm: int | None = Field(default=None, ge=0)
    status: ApartmentStatus = "considering"

    asking_price: float = Field(default=0.0, ge=0.0)
    asking_price_display: str | None = Field(default=None, max_length=120)
    our_offer: float | None = Field(default=None, ge=0.0)
    estimated_rental_yield: float = Field(default=5.0, ge=0.0, le=100.0)
    body_corp_annual: float = Field(default=0.0, ge=0.0)
    council_fees_annual: float = Field(default=0.0, ge=0.0)
    other_annual_fees: float = Field(default=0.0, ge=0.0)
    management_fee_pct: float = Field(default=0.0, ge=0.0, le=100.0)

    agent_name: str | None = Field(default=None, max_length=120)
    agent_phone: str | None = Field(default=None, max_length=60)

    @model_validator(mode="after")
    def default_offer_to_asking(self) -> "ApartmentCreate":
        if self.our_offer is None:
            self.our_offer = self.asking_price
        return self


class ApartmentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    suburb: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=20)
    source: ApartmentSource | None = None
    listing_url: str | None = None
    image_url: str | None = None
    property_type: str | None = Field(default=None, max_length=60)
    bedrooms: int | None = Field(default=None, ge=0)
    bathrooms: int | None = Field(default=None, ge=0)
    parking: int | None = Field(default=None, ge=0)
    internal_sqm: int | None = Field(default=None, ge=0)
    status: ApartmentStatus | None = None

    asking_price: float | None = Field(default=None, ge=0.0)
    asking_price_display: str | None = Field(default=None, max_length=120)
    our_offer: float | None = Field(default=None, ge=0.0)
    estimated_rental_yield: float | None = Field(default=None, ge=0.0, le=100.0)
    body_corp_annual: float | None = Field(default=None, ge=0.0)
    council_fees_annual: float | None = Field(default=None, ge=0.0)
    other_annual_fees: float | None = Field(default=None, ge=0.0)
    management_fee_pct: float | None = Field(default=None, ge=0.0, le=100.0)

    agent_name: str | None = Field(default=None, max_length=120)
    agent_phone: str | None = Field(default=None, max_length=60)


class ApartmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    suburb: str | None = None
    state: str | None = None
    source: str
    listing_url: str | None = None
    image_url: str | None = None
    property_type: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None
    parking: int | None = None
    internal_sqm: int | None = None
    status: str

    asking_price: float
    asking_price_display: str | None = None
    our_offer: float
    estimated_rental_yield: float
    body_corp_annual: float
    council_fees_annual: float
    other_annual_fees: float
    management_fee_pct: float

    agent_name: str | None = None
    agent_phone: str | None = None

    created_at: datetime
    updated_at: datetime

    metrics: FinancialMetrics
    notes_count: int
    notes: list[NoteResponse] = Field(default_factory=list)


class ImportUrlRequest(BaseModel):
    url: str = Field(..., min_length=1)


class ImportTextRequest(BaseModel):
    text: str = Field(..., min_length=1)
    url: str | None = None


class ImportPrefillData(BaseModel):
    title: str | None = None
    suburb: str | None = None
    state: str | None = None
    source: ApartmentSource = "realestate"
    listing_url: str | None = None
    image_url: str | None = None
    property_type: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None
    parking: int | None = None
    internal_sqm: int | None = None
    asking_price: float | None = None
    asking_price_display: str | None = None
    our_offer: float | None = None
    estimated_rental_yield: float | None = None
    weekly_rent_estimate: float | None = None
    body_corp_annual: float | None = None
    council_fees_annual: float | None = None
    other_annual_fees: float | None = None
    agent_name: str | None = None
    agent_phone: str | None = None


class ImportResponse(BaseModel):
    status: ImportStatus
    message: str
    extracted_fields: list[str] = Field(default_factory=list)
    data: ImportPrefillData
