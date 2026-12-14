from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.calculations import calculate_metrics
from app.config import settings
from app.database import get_db, init_db
from app.importer import parse_listing_text, scrape_realestate_url
from app.models import Apartment, Note
from app.schemas import (
    ApartmentCreate,
    ApartmentResponse,
    ApartmentUpdate,
    FinancialMetrics,
    ImportResponse,
    ImportTextRequest,
    ImportUrlRequest,
    NoteCreate,
    NoteResponse,
    NoteUpdate,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="House Hunter API",
    description="Investment apartment tracking, yield calculation, and agent notes API.",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = settings.get_cors_origins_list()
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials="*" not in cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _serialize_apartment(apartment: Apartment) -> ApartmentResponse:
    metrics = FinancialMetrics(
        **calculate_metrics(
            asking_price=apartment.asking_price,
            our_offer=apartment.our_offer,
            estimated_rental_yield=apartment.estimated_rental_yield,
            body_corp_annual=apartment.body_corp_annual,
            council_fees_annual=apartment.council_fees_annual,
            other_annual_fees=apartment.other_annual_fees,
            management_fee_pct=apartment.management_fee_pct,
        )
    )
    notes = [NoteResponse.model_validate(n) for n in apartment.notes]
    return ApartmentResponse(
        id=apartment.id,
        title=apartment.title,
        suburb=apartment.suburb,
        state=apartment.state,
        source=apartment.source,
        listing_url=apartment.listing_url,
        image_url=apartment.image_url,
        property_type=apartment.property_type,
        bedrooms=apartment.bedrooms,
        bathrooms=apartment.bathrooms,
        parking=apartment.parking,
        internal_sqm=apartment.internal_sqm,
        status=apartment.status,
        asking_price=apartment.asking_price,
        asking_price_display=apartment.asking_price_display,
        our_offer=apartment.our_offer,
        estimated_rental_yield=apartment.estimated_rental_yield,
        body_corp_annual=apartment.body_corp_annual,
        council_fees_annual=apartment.council_fees_annual,
        other_annual_fees=apartment.other_annual_fees,
        management_fee_pct=apartment.management_fee_pct,
        agent_name=apartment.agent_name,
        agent_phone=apartment.agent_phone,
        created_at=apartment.created_at,
        updated_at=apartment.updated_at,
        metrics=metrics,
        notes_count=len(notes),
        notes=notes,
    )


def _get_apartment_or_404(db: Session, apartment_id: int) -> Apartment:
    stmt = (
        select(Apartment)
        .options(selectinload(Apartment.notes))
        .where(Apartment.id == apartment_id)
    )
    apartment = db.scalars(stmt).first()
    if not apartment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Apartment {apartment_id} not found",
        )
    return apartment


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/apartments", response_model=list[ApartmentResponse])
def list_apartments(db: Session = Depends(get_db)) -> list[ApartmentResponse]:
    stmt = (
        select(Apartment)
        .options(selectinload(Apartment.notes))
        .order_by(Apartment.updated_at.desc(), Apartment.id.desc())
    )
    apartments = db.scalars(stmt).all()
    return [_serialize_apartment(apt) for apt in apartments]


@app.post(
    "/api/apartments",
    response_model=ApartmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_apartment(
    payload: ApartmentCreate,
    db: Session = Depends(get_db),
) -> ApartmentResponse:
    apartment = Apartment(**payload.model_dump())
    db.add(apartment)
    db.commit()
    db.refresh(apartment)
    apartment = _get_apartment_or_404(db, apartment.id)
    return _serialize_apartment(apartment)


@app.get("/api/apartments/{apartment_id}", response_model=ApartmentResponse)
def get_apartment(
    apartment_id: int,
    db: Session = Depends(get_db),
) -> ApartmentResponse:
    apartment = _get_apartment_or_404(db, apartment_id)
    return _serialize_apartment(apartment)


@app.patch("/api/apartments/{apartment_id}", response_model=ApartmentResponse)
def update_apartment(
    apartment_id: int,
    payload: ApartmentUpdate,
    db: Session = Depends(get_db),
) -> ApartmentResponse:
    apartment = _get_apartment_or_404(db, apartment_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(apartment, field, value)
    apartment.updated_at = datetime.now(timezone.utc)
    db.commit()
    apartment = _get_apartment_or_404(db, apartment.id)
    return _serialize_apartment(apartment)


@app.delete(
    "/api/apartments/{apartment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_apartment(
    apartment_id: int,
    db: Session = Depends(get_db),
) -> Response:
    apartment = _get_apartment_or_404(db, apartment_id)
    db.delete(apartment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post(
    "/api/apartments/{apartment_id}/notes",
    response_model=NoteResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_note(
    apartment_id: int,
    payload: NoteCreate,
    db: Session = Depends(get_db),
) -> NoteResponse:
    apartment = _get_apartment_or_404(db, apartment_id)
    note = Note(
        apartment_id=apartment.id,
        category=payload.category,
        author=payload.author,
        content=payload.content,
    )
    apartment.updated_at = datetime.now(timezone.utc)
    db.add(note)
    db.commit()
    db.refresh(note)
    return NoteResponse.model_validate(note)


@app.patch("/api/notes/{note_id}", response_model=NoteResponse)
def update_note(
    note_id: int,
    payload: NoteUpdate,
    db: Session = Depends(get_db),
) -> NoteResponse:
    note = db.get(Note, note_id)
    if not note:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Note {note_id} not found",
        )
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(note, field, value)
    now = datetime.now(timezone.utc)
    note.updated_at = now
    if note.apartment is not None:
        note.apartment.updated_at = now
    db.commit()
    db.refresh(note)
    return NoteResponse.model_validate(note)


@app.delete(
    "/api/notes/{note_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_note(
    note_id: int,
    db: Session = Depends(get_db),
) -> Response:
    note = db.get(Note, note_id)
    if not note:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Note {note_id} not found",
        )
    if note.apartment is not None:
        note.apartment.updated_at = datetime.now(timezone.utc)
    db.delete(note)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post("/api/import/realestate", response_model=ImportResponse)
async def import_realestate_url(payload: ImportUrlRequest) -> ImportResponse:
    return await scrape_realestate_url(payload.url)


@app.post("/api/import/parse-text", response_model=ImportResponse)
def import_listing_text(payload: ImportTextRequest) -> ImportResponse:
    return parse_listing_text(payload.text, url=payload.url)


@app.post(
    "/api/seed-samples",
    response_model=list[ApartmentResponse],
    status_code=status.HTTP_201_CREATED,
)
def seed_sample_apartments(
    db: Session = Depends(get_db),
) -> list[ApartmentResponse]:
    sample_specs = [
        {
            "apartment": {
                "title": "14/28 Darling Street, South Yarra",
                "suburb": "South Yarra",
                "state": "VIC",
                "source": "realestate",
                "listing_url": "https://www.realestate.com.au/property-apartment-vic-south+yarra-146210948",
                "property_type": "Apartment",
                "bedrooms": 2,
                "bathrooms": 1,
                "parking": 1,
                "internal_sqm": 68,
                "status": "shortlisted",
                "asking_price": 620000.0,
                "asking_price_display": "$590,000 - $640,000",
                "our_offer": 585000.0,
                "estimated_rental_yield": 5.35,
                "body_corp_annual": 4480.0,
                "council_fees_annual": 1340.0,
                "other_annual_fees": 740.0,
                "management_fee_pct": 6.6,
                "agent_name": "Claire Henderson",
                "agent_phone": "0491 570 156",
            },
            "notes": [
                {
                    "category": "agent_call",
                    "author": "Me",
                    "content": "Vendor relocating interstate — Claire hinted an unconditional offer around $585k with a 45-day settlement would be seriously considered before auction.",
                },
                {
                    "category": "strata",
                    "author": "Me",
                    "content": "Reviewed Section 32 & AGM minutes: healthy $118k maintenance fund, no special levies planned. Lift servicing upgraded in 2024.",
                },
            ],
        },
        {
            "apartment": {
                "title": "305/192 Sydney Road, Brunswick",
                "suburb": "Brunswick",
                "state": "VIC",
                "source": "realestate",
                "listing_url": "https://www.realestate.com.au/property-apartment-vic-brunswick-146188321",
                "property_type": "Apartment",
                "bedrooms": 2,
                "bathrooms": 2,
                "parking": 1,
                "internal_sqm": 74,
                "status": "inspected",
                "asking_price": 565000.0,
                "asking_price_display": "$550,000 - $580,000",
                "our_offer": 545000.0,
                "estimated_rental_yield": 5.6,
                "body_corp_annual": 5120.0,
                "council_fees_annual": 1280.0,
                "other_annual_fees": 720.0,
                "management_fee_pct": 6.6,
                "agent_name": "Marcus Bell",
                "agent_phone": "0491 570 157",
            },
            "notes": [
                {
                    "category": "inspection",
                    "author": "Me",
                    "content": "Quiet rear-facing balcony away from Sydney Rd tram noise. Good natural light, timber floors clean, kitchen appliances original (~8 yrs old).",
                },
                {
                    "category": "agent_call",
                    "author": "Me",
                    "content": "Currently tenanted at $590/wk until November; tenants keen to renew at $610/wk.",
                },
            ],
        },
        {
            "apartment": {
                "title": "8/41 Illawarra Road, Marrickville",
                "suburb": "Marrickville",
                "state": "NSW",
                "source": "realestate",
                "listing_url": "https://www.realestate.com.au/property-unit-nsw-marrickville-146304712",
                "property_type": "Unit",
                "bedrooms": 2,
                "bathrooms": 1,
                "parking": 1,
                "internal_sqm": 76,
                "status": "offer_made",
                "asking_price": 760000.0,
                "asking_price_display": "Guide $760,000",
                "our_offer": 730000.0,
                "estimated_rental_yield": 4.95,
                "body_corp_annual": 3920.0,
                "council_fees_annual": 1480.0,
                "other_annual_fees": 710.0,
                "management_fee_pct": 5.5,
                "agent_name": "Sophie Nguyen",
                "agent_phone": "0491 570 158",
            },
            "notes": [
                {
                    "category": "strata",
                    "author": "Me",
                    "content": "Double-brick walk-up block of 12 — low strata ($980/qtr) because there is no lift or pool. Roof replaced 3 years ago.",
                },
                {
                    "category": "agent_call",
                    "author": "Me",
                    "content": "Submitted written offer at $730k subject to strata report review. Sophie presenting to vendor tonight.",
                },
            ],
        },
        {
            "apartment": {
                "title": "6/74 Merthyr Road, New Farm (Off-Market)",
                "suburb": "New Farm",
                "state": "QLD",
                "source": "manual",
                "listing_url": None,
                "property_type": "Apartment",
                "bedrooms": 2,
                "bathrooms": 1,
                "parking": 1,
                "internal_sqm": 72,
                "status": "considering",
                "asking_price": 645000.0,
                "asking_price_display": "Off-market $645,000",
                "our_offer": 625000.0,
                "estimated_rental_yield": 5.45,
                "body_corp_annual": 4680.0,
                "council_fees_annual": 1820.0,
                "other_annual_fees": 860.0,
                "management_fee_pct": 7.7,
                "agent_name": "Liam Gallagher",
                "agent_phone": "0491 570 159",
            },
            "notes": [
                {
                    "category": "general",
                    "author": "Me",
                    "content": "Introduced off-market via buyer's agent network. Boutique art-deco block 300m from New Farm Park; private inspection booked for Saturday 10:30am.",
                },
            ],
        },
    ]

    created_ids: list[int] = []
    for spec in sample_specs:
        apt = Apartment(**spec["apartment"])
        db.add(apt)
        db.flush()
        for note_data in spec["notes"]:
            db.add(Note(apartment_id=apt.id, **note_data))
        created_ids.append(apt.id)

    db.commit()

    stmt = (
        select(Apartment)
        .options(selectinload(Apartment.notes))
        .where(Apartment.id.in_(created_ids))
        .order_by(Apartment.updated_at.desc(), Apartment.id.desc())
    )
    created = db.scalars(stmt).all()
    return [_serialize_apartment(apt) for apt in created]
