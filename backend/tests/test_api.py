import os

# Ensure importing app.database / app.main never tries to connect to Postgres during tests
os.environ["DATABASE_URL"] = "sqlite:///:memory:"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.calculations import calculate_metrics
from app.database import Base, get_db
from app.importer import parse_listing_text, parse_realestate_url
from app.main import app
from app.models import Note


@pytest.fixture()
def db_session_factory():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_fk(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    try:
        yield TestingSessionLocal
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(db_session_factory):
    def override_get_db():
        db = db_session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Financial Calculations Tests
# ---------------------------------------------------------------------------


def test_calculate_metrics_zero_price():
    metrics = calculate_metrics(
        asking_price=0.0,
        our_offer=0.0,
        estimated_rental_yield=5.0,
        body_corp_annual=4800.0,
        council_fees_annual=1200.0,
    )
    assert metrics["effective_price"] == 0.0
    assert metrics["gross_annual_rent"] == 0.0
    assert metrics["gross_monthly_rent"] == 0.0
    assert metrics["weekly_rent"] == 0.0
    assert metrics["monthly_body_corp"] == 400.0
    assert metrics["monthly_council_fees"] == 100.0
    assert metrics["total_monthly_fees"] == 500.0
    assert metrics["total_annual_fees"] == 6000.0
    assert metrics["net_monthly_takehome"] == -500.0
    assert metrics["net_annual_takehome"] == -6000.0
    assert metrics["net_yield_pct"] == 0.0
    assert metrics["fees_to_rent_pct"] == 0.0
    assert metrics["discount_vs_asking"] == 0.0
    assert metrics["discount_vs_asking_pct"] == 0.0


def test_calculate_metrics_offer_overrides_asking():
    metrics = calculate_metrics(
        asking_price=600_000.0,
        our_offer=540_000.0,
        estimated_rental_yield=5.0,
        body_corp_annual=4800.0,
        council_fees_annual=1200.0,
        other_annual_fees=600.0,
        management_fee_pct=6.0,
    )
    # Effective price = 540,000 -> gross annual rent = 27,000 -> monthly = 2,250
    assert metrics["effective_price"] == 540_000.0
    assert metrics["gross_annual_rent"] == 27_000.0
    assert metrics["gross_monthly_rent"] == 2250.0
    assert metrics["weekly_rent"] == round(27_000.0 / 52.0, 2)
    assert metrics["monthly_body_corp"] == 400.0
    assert metrics["monthly_council_fees"] == 100.0
    assert metrics["monthly_other_fees"] == 50.0
    assert metrics["monthly_management_fee"] == 135.0
    assert metrics["total_monthly_fees"] == 685.0
    assert metrics["total_annual_fees"] == 8220.0
    assert metrics["net_monthly_takehome"] == 1565.0
    assert metrics["net_annual_takehome"] == 18_780.0
    assert metrics["net_yield_pct"] == round(18_780.0 / 540_000.0 * 100.0, 2)
    assert metrics["fees_to_rent_pct"] == round(685.0 / 2250.0 * 100.0, 2)
    assert metrics["discount_vs_asking"] == 60_000.0
    assert metrics["discount_vs_asking_pct"] == 10.0


def test_calculate_metrics_fallback_to_asking_when_offer_zero():
    metrics = calculate_metrics(
        asking_price=500_000.0,
        our_offer=0.0,
        estimated_rental_yield=6.0,
        body_corp_annual=3600.0,
        council_fees_annual=1200.0,
    )
    assert metrics["effective_price"] == 500_000.0
    assert metrics["gross_annual_rent"] == 30_000.0
    assert metrics["gross_monthly_rent"] == 2500.0
    assert metrics["total_monthly_fees"] == 400.0
    assert metrics["net_monthly_takehome"] == 2100.0
    assert metrics["discount_vs_asking"] == 0.0
    assert metrics["discount_vs_asking_pct"] == 0.0


# ---------------------------------------------------------------------------
# API Health & Apartment CRUD Tests
# ---------------------------------------------------------------------------


def test_health_endpoint(client: TestClient):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_apartment_crud_and_partial_patch(client: TestClient):
    # Create apartment without our_offer -> defaults to asking_price
    create_payload = {
        "title": "12/45 Toorak Road, South Yarra",
        "suburb": "South Yarra",
        "state": "VIC",
        "source": "realestate",
        "listing_url": "https://www.realestate.com.au/property-apartment-vic-south+yarra-145678901",
        "bedrooms": 2,
        "bathrooms": 1,
        "parking": 1,
        "internal_sqm": 70,
        "asking_price": 600_000.0,
        "estimated_rental_yield": 5.0,
        "body_corp_annual": 4800.0,
        "council_fees_annual": 1200.0,
    }
    create_resp = client.post("/api/apartments", json=create_payload)
    assert create_resp.status_code == 201
    apt = create_resp.json()
    apt_id = apt["id"]

    assert apt["our_offer"] == 600_000.0
    assert apt["metrics"]["effective_price"] == 600_000.0
    assert apt["metrics"]["gross_monthly_rent"] == 2500.0
    assert apt["metrics"]["net_monthly_takehome"] == 2000.0
    assert apt["notes_count"] == 0
    assert apt["notes"] == []

    # List apartments
    list_resp = client.get("/api/apartments")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1
    assert list_resp.json()[0]["id"] == apt_id

    # Partial PATCH updating our_offer and estimated_rental_yield
    patch_resp = client.patch(
        f"/api/apartments/{apt_id}",
        json={"our_offer": 550_000.0, "estimated_rental_yield": 6.0},
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["title"] == "12/45 Toorak Road, South Yarra"
    assert updated["asking_price"] == 600_000.0
    assert updated["our_offer"] == 550_000.0
    assert updated["estimated_rental_yield"] == 6.0
    # 550,000 * 6% = 33,000/yr = 2,750/mo - 500/mo fees = 2,250/mo
    assert updated["metrics"]["gross_monthly_rent"] == 2750.0
    assert updated["metrics"]["net_monthly_takehome"] == 2250.0
    assert updated["metrics"]["discount_vs_asking"] == 50_000.0

    # Get by ID
    get_resp = client.get(f"/api/apartments/{apt_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["our_offer"] == 550_000.0

    # Delete apartment
    del_resp = client.delete(f"/api/apartments/{apt_id}")
    assert del_resp.status_code == 204

    # Subsequent GET returns 404
    missing_resp = client.get(f"/api/apartments/{apt_id}")
    assert missing_resp.status_code == 404


# ---------------------------------------------------------------------------
# Notes CRUD & Cascade Delete Tests
# ---------------------------------------------------------------------------


def test_notes_crud_and_cascade_delete(client: TestClient, db_session_factory):
    apt_resp = client.post(
        "/api/apartments",
        json={"title": "3/18 Barkly Street, St Kilda", "asking_price": 520_000.0},
    )
    assert apt_resp.status_code == 201
    apt_id = apt_resp.json()["id"]

    # Create two notes
    n1_resp = client.post(
        f"/api/apartments/{apt_id}/notes",
        json={
            "category": "agent_call",
            "author": "Me",
            "content": "Agent confirmed vendor wants quick settlement.",
        },
    )
    assert n1_resp.status_code == 201
    n1 = n1_resp.json()
    assert n1["category"] == "agent_call"

    n2_resp = client.post(
        f"/api/apartments/{apt_id}/notes",
        json={
            "category": "strata",
            "author": "Me",
            "content": "Sinking fund has $95k balance.",
        },
    )
    assert n2_resp.status_code == 201
    n2 = n2_resp.json()

    # Update first note
    patch_note_resp = client.patch(
        f"/api/notes/{n1['id']}",
        json={"content": "Updated: vendor open to 30-day settlement."},
    )
    assert patch_note_resp.status_code == 200
    assert patch_note_resp.json()["content"] == "Updated: vendor open to 30-day settlement."

    # Verify apartment response includes both notes
    apt_detail = client.get(f"/api/apartments/{apt_id}").json()
    assert apt_detail["notes_count"] == 2
    assert len(apt_detail["notes"]) == 2

    # Delete one note directly
    del_note_resp = client.delete(f"/api/notes/{n1['id']}")
    assert del_note_resp.status_code == 204
    assert client.get(f"/api/apartments/{apt_id}").json()["notes_count"] == 1

    # Delete apartment -> remaining note should cascade delete
    del_apt_resp = client.delete(f"/api/apartments/{apt_id}")
    assert del_apt_resp.status_code == 204

    with db_session_factory() as db:
        remaining_notes = db.scalars(select(Note)).all()
        assert remaining_notes == []

    # Updating deleted note returns 404
    assert (
        client.patch(f"/api/notes/{n2['id']}", json={"content": "Should fail"}).status_code
        == 404
    )


# ---------------------------------------------------------------------------
# URL Parser & Listing Text Parser Tests
# ---------------------------------------------------------------------------


def test_parse_realestate_url_variants():
    parsed1 = parse_realestate_url(
        "https://www.realestate.com.au/property-apartment-vic-south+yarra-145678901?sourcePage=rea:buy:srp"
    )
    assert parsed1["is_realestate"] is True
    assert parsed1["property_type"] == "Apartment"
    assert parsed1["state"] == "VIC"
    assert parsed1["suburb"] == "South Yarra"
    assert parsed1["listing_id"] == "145678901"
    assert (
        parsed1["listing_url"]
        == "https://www.realestate.com.au/property-apartment-vic-south+yarra-145678901"
    )

    parsed2 = parse_realestate_url(
        "https://www.realestate.com.au/sold/property-unit-nsw-marrickville-142345678"
    )
    assert parsed2["property_type"] == "Unit"
    assert parsed2["state"] == "NSW"
    assert parsed2["suburb"] == "Marrickville"
    assert parsed2["listing_id"] == "142345678"

    parsed3 = parse_realestate_url(
        "m.realestate.com.au/property-townhouse-qld-new+farm-149998877"
    )
    assert parsed3["is_realestate"] is True
    assert parsed3["property_type"] == "Townhouse"
    assert parsed3["state"] == "QLD"
    assert parsed3["suburb"] == "New Farm"
    assert parsed3["listing_id"] == "149998877"


def test_parse_listing_text_australian_format(client: TestClient):
    sample_text = """
    14/28 Darling Street, South Yarra VIC 3141
    Price guide: $550,000 - $590,000
    2 Bed | 1 Bath | 1 Car | 68 sqm
    Currently leased at $600 per week.
    Body Corporate: $1,150/qtr
    Council Rates: $1,420 p.a.
    Water rates: $180 per quarter
    Listing Agent: Sarah Mitchell
    Phone: 0412 345 678
    """

    result = parse_listing_text(
        sample_text,
        url="https://www.realestate.com.au/property-apartment-vic-south+yarra-145678901",
    )
    assert result.status == "parsed"
    data = result.data
    assert data.suburb == "South Yarra"
    assert data.state == "VIC"
    assert data.asking_price == 570_000.0
    assert data.our_offer == 570_000.0
    assert data.bedrooms == 2
    assert data.bathrooms == 1
    assert data.parking == 1
    assert data.internal_sqm == 68
    assert data.weekly_rent_estimate == 600.0
    # 600 * 52 / 570,000 * 100 = 5.47%
    assert data.estimated_rental_yield == round((600.0 * 52.0 / 570_000.0) * 100.0, 2)
    assert data.body_corp_annual == 4600.0
    assert data.council_fees_annual == 1420.0
    assert data.other_annual_fees == 720.0
    assert data.agent_name == "Sarah Mitchell"
    assert data.agent_phone == "0412 345 678"

    # Also verify via HTTP endpoint
    api_resp = client.post(
        "/api/import/parse-text",
        json={"text": sample_text},
    )
    assert api_resp.status_code == 200
    body = api_resp.json()
    assert body["status"] == "parsed"
    assert body["data"]["asking_price"] == 570_000.0
    assert body["data"]["body_corp_annual"] == 4600.0


# ---------------------------------------------------------------------------
# Seed Samples Endpoint Tests
# ---------------------------------------------------------------------------


def test_seed_samples_endpoint(client: TestClient):
    resp = client.post("/api/seed-samples")
    assert resp.status_code == 201
    seeded = resp.json()
    assert len(seeded) == 4

    sources = {item["source"] for item in seeded}
    assert sources == {"realestate", "manual"}

    for item in seeded:
        assert item["asking_price"] > 0
        assert item["our_offer"] > 0
        assert item["notes_count"] >= 1
        assert item["metrics"]["net_monthly_takehome"] is not None

    # Confirm persisted in GET /api/apartments
    list_resp = client.get("/api/apartments")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 4
