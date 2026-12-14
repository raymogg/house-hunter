import json
import re
from typing import Any
from urllib.parse import unquote_plus, urlparse

import httpx
from bs4 import BeautifulSoup

from app.schemas import ImportPrefillData, ImportResponse

AU_STATES = ("NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT")
AU_STATE_PATTERN = r"(?:NSW|VIC|QLD|WA|SA|TAS|ACT|NT)"

PROPERTY_TYPE_MAP = {
    "apartment": "Apartment",
    "unit": "Unit",
    "unit apartment": "Apartment",
    "apartment unit": "Apartment",
    "unitblock": "Apartment",
    "flat": "Flat",
    "studio": "Studio",
    "townhouse": "Townhouse",
    "house": "House",
    "villa": "Villa",
    "penthouse": "Penthouse",
    "terrace": "Terrace",
    "duplex": "Duplex",
}

STREET_TYPES = (
    r"Street|St|Road|Rd|Avenue|Ave|Parade|Pde|Drive|Dr|Lane|Ln|Court|Ct|"
    r"Place|Pl|Crescent|Cres|Terrace|Tce|Boulevard|Blvd|Highway|Hwy|Close|Cl|"
    r"Grove|Gr|Way|Esplanade|Esp|Circuit|Cct|Walk|Square|Sq|Promenade|Prom|"
    r"Rise|Mews|Row|Quay|Gardens|Gdns"
)

BOT_CHALLENGE_MARKERS = (
    "kpsdk",
    "kasada",
    "cf-browser-verification",
    "attention required! | cloudflare",
    "pardon our interruption",
    "verify you are human",
    "access denied",
    "g-recaptcha",
    "hcaptcha",
)

BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": (
        "text/html,application/xhtml+xml,application/xml;q=0.9,"
        "image/avif,image/webp,*/*;q=0.8"
    ),
    "Accept-Language": "en-AU,en;q=0.9",
    "Cache-Control": "no-cache",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Upgrade-Insecure-Requests": "1",
}


def _normalize_property_type(raw: str | None) -> str | None:
    if not raw:
        return None
    cleaned = re.sub(r"[+_-]+", " ", unquote_plus(raw)).strip().lower()
    if not cleaned:
        return None
    return PROPERTY_TYPE_MAP.get(cleaned, cleaned.title())


def _normalize_suburb(raw: str | None) -> str | None:
    if not raw:
        return None
    cleaned = re.sub(r"[-_]+", " ", unquote_plus(raw))
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not cleaned:
        return None
    return cleaned.title()


def parse_realestate_url(url: str) -> dict[str, Any]:
    """Parse a realestate.com.au URL to extract property type, state, suburb, and listing ID."""
    raw = url.strip()
    if not raw:
        return {
            "is_realestate": False,
            "listing_url": None,
            "listing_id": None,
            "property_type": None,
            "suburb": None,
            "state": None,
            "suggested_title": None,
        }

    if not re.match(r"^https?://", raw, re.IGNORECASE):
        raw = f"https://{raw}"

    parsed = urlparse(raw)
    host = (parsed.netloc or "").lower()
    is_realestate = "realestate.com.au" in host
    path = parsed.path or ""

    listing_id: str | None = None
    property_type: str | None = None
    suburb: str | None = None
    state: str | None = None
    suggested_title: str | None = None

    # Standard listing URL: /property-apartment-vic-south+yarra-145678901
    # Also matches /sold/property-..., /buy/property-..., /rent/property-...
    match = re.search(
        r"property-([a-z0-9+_-]+?)-(nsw|vic|qld|wa|sa|tas|act|nt)-([a-z0-9+%._-]+)-(\d+)(?:/|$)",
        path,
        re.IGNORECASE,
    )
    if match:
        property_type = _normalize_property_type(match.group(1))
        state = match.group(2).upper()
        suburb = _normalize_suburb(match.group(3))
        listing_id = match.group(4)
        canonical_url = f"{parsed.scheme}://{parsed.netloc}{path.rstrip('/')}"
    else:
        # Property profile URL fallback: /property/unit-4-12-toorak-rd-south-yarra-vic-3141
        profile_match = re.search(
            r"/property/([a-z0-9-]+)-(nsw|vic|qld|wa|sa|tas|act|nt)-(\d{4})(?:/|$)",
            path,
            re.IGNORECASE,
        )
        if profile_match:
            slug = profile_match.group(1).replace("-", " ").strip().title()
            state = profile_match.group(2).upper()
            suggested_title = f"{slug}, {state} {profile_match.group(3)}"
        canonical_url = f"{parsed.scheme}://{parsed.netloc}{path.rstrip('/')}"
        if parsed.query and not is_realestate:
            canonical_url = f"{canonical_url}?{parsed.query}"

    if not suggested_title:
        if property_type and suburb and state:
            suggested_title = f"{property_type} in {suburb}, {state}"
        elif suburb and state:
            suggested_title = f"Property in {suburb}, {state}"
        elif listing_id:
            suggested_title = f"Realestate Listing #{listing_id}"

    return {
        "is_realestate": is_realestate,
        "listing_url": canonical_url,
        "listing_id": listing_id,
        "property_type": property_type,
        "suburb": suburb,
        "state": state,
        "suggested_title": suggested_title,
    }


def _parse_dollar_value(raw: str) -> float | None:
    cleaned = raw.strip().replace("$", "").replace(",", "").replace(" ", "").lower()
    if not cleaned:
        return None
    multiplier = 1.0
    if cleaned.endswith("m"):
        multiplier = 1_000_000.0
        cleaned = cleaned[:-1]
    elif cleaned.endswith("k"):
        multiplier = 1_000.0
        cleaned = cleaned[:-1]
    try:
        return float(cleaned) * multiplier
    except ValueError:
        return None


def _annualize_fee(amount: float, period_raw: str | None) -> float:
    if not period_raw:
        return round(amount, 2)
    p = period_raw.lower().strip()
    if any(tok in p for tok in ("qtr", "quarter", "pq", "p.q", "/q")):
        return round(amount * 4.0, 2)
    if any(tok in p for tok in ("month", "mth", "pm", "p.m", "/m")):
        return round(amount * 12.0, 2)
    if any(tok in p for tok in ("week", "wk", "pw", "p.w", "/w")):
        return round(amount * 52.0, 2)
    return round(amount, 2)


def _extract_asking_price(text: str) -> tuple[float | None, str | None]:
    # Ignore dollar values that clearly belong to fees or weekly rent
    fee_prefix_re = re.compile(
        r"(?:body\s*corp|strata|owners?\s*corp|\boc\b|council|water|rent|leased|levy|levies|rates?)\s*[:\-~approx.\s]*$",
        re.IGNORECASE,
    )
    fee_suffix_re = re.compile(
        r"^\s*(?:p\.?\s*[wqmy]\.?|/\s*(?:w|wk|week|q|qtr|quarter|m|mth|month|y|yr|year)|"
        r"per\s*(?:week|quarter|month|annum|year)|quarterly|weekly|monthly)",
        re.IGNORECASE,
    )

    # 1. Price range: $550,000 - $590,000 or $550k - $590k
    range_re = re.compile(
        r"(?:(?:offers?\s*(?:over|from|between)|price\s*guide|guide|from|asking)\s*[:\-]?\s*)?"
        r"\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*[kKmM])\s*(?:-|–|—|to)\s*"
        r"\$?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*[kKmM])",
        re.IGNORECASE,
    )
    for m in range_re.finditer(text):
        before = text[max(0, m.start() - 45) : m.start()]
        after = text[m.end() : min(len(text), m.end() + 25)]
        if fee_prefix_re.search(before) or fee_suffix_re.search(after):
            continue
        low = _parse_dollar_value(m.group(1))
        high = _parse_dollar_value(m.group(2))
        if low and high and 50_000 <= low <= 50_000_000 and 50_000 <= high <= 50_000_000:
            midpoint = round((low + high) / 2.0, 2)
            display = re.sub(r"\s+", " ", m.group(0)).strip()
            return midpoint, display

    # 2. Single asking price: $580,000, $580k, $1.2m
    single_re = re.compile(
        r"(?:(?:offers?\s*(?:over|from|above)|price\s*guide|guide|from|asking(?:\s*price)?)\s*[:\-]?\s*)?"
        r"\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*[kKmM])\b",
        re.IGNORECASE,
    )
    for m in single_re.finditer(text):
        before = text[max(0, m.start() - 45) : m.start()]
        after = text[m.end() : min(len(text), m.end() + 25)]
        if fee_prefix_re.search(before) or fee_suffix_re.search(after):
            continue
        val = _parse_dollar_value(m.group(1))
        if val and 50_000 <= val <= 50_000_000:
            display = re.sub(r"\s+", " ", m.group(0)).strip()
            return round(val, 2), display

    return None, None


def _extract_weekly_rent(text: str) -> float | None:
    # Labeled rent first (e.g., "Rental estimate: $580 - $620 per week", "Leased at $600 pw")
    labeled_re = re.compile(
        r"(?:rent(?:al)?(?:\s*(?:estimate|appraisal|income|return|potential|guide))?|"
        r"currently\s*(?:leased|rented)(?:\s*(?:at|for))?|"
        r"leased\s*(?:at|for)|expected\s*rent|est\.?\s*rent)"
        r"[^$\n]{0,35}\$\s*(\d{3,4}(?:,\d{3})?)"
        r"(?:\s*(?:-|–|—|to)\s*\$?\s*(\d{3,4}(?:,\d{3})?))?"
        r"(?:\s*(?:p\.?\s*w\.?|/\s*(?:wk|week|w)|per\s*week|weekly))?",
        re.IGNORECASE,
    )
    m = labeled_re.search(text)
    if m:
        low = _parse_dollar_value(m.group(1))
        high = _parse_dollar_value(m.group(2)) if m.group(2) else None
        if low and 100 <= low <= 10_000:
            if high and 100 <= high <= 10_000:
                return round((low + high) / 2.0, 2)
            return round(low, 2)

    # Standalone "$580 - $620 pw" or "$600 per week"
    standalone_re = re.compile(
        r"\$\s*(\d{3,4})(?:\s*(?:-|–|—|to)\s*\$?\s*(\d{3,4}))?"
        r"\s*(?:p\.?\s*w\.?|/\s*(?:wk|week|w)\b|per\s*week\b|weekly\b)",
        re.IGNORECASE,
    )
    m = standalone_re.search(text)
    if m:
        low = _parse_dollar_value(m.group(1))
        high = _parse_dollar_value(m.group(2)) if m.group(2) else None
        if low and 100 <= low <= 10_000:
            if high and 100 <= high <= 10_000:
                return round((low + high) / 2.0, 2)
            return round(low, 2)

    return None


def _extract_annual_fee(text: str, label_pattern: str) -> float | None:
    pattern = re.compile(
        rf"(?:{label_pattern})[^$\n]{{0,45}}"
        r"\$\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?(?:\s*[kK])?)"
        r"(?:\s*(?:-|–|—|to)\s*\$?\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?(?:\s*[kK])?))?"
        r"(\s*(?:per\s*(?:quarter|qtr|annum|year|yr|month|week)|"
        r"p\.?\s*[qaymw]\.?|/\s*(?:qtr|quarter|yr|year|annum|mth|month|wk|week|q|y|m|w)\b|"
        r"quarterly|annually|yearly|monthly|weekly))?",
        re.IGNORECASE,
    )
    m = pattern.search(text)
    if not m:
        return None

    low = _parse_dollar_value(m.group(1))
    high = _parse_dollar_value(m.group(2)) if m.group(2) else None
    if low is None:
        return None
    amount = (low + high) / 2.0 if high is not None else low
    return _annualize_fee(amount, m.group(3))


def _extract_address_and_location(text: str) -> tuple[str | None, str | None, str | None]:
    # Full Australian address with street type and optional suburb/state/postcode
    suburb_word = r"(?!(?:NSW|VIC|QLD|WA|SA|TAS|ACT|NT)\b)[A-Z][A-Za-z'\-]+"
    addr_re = re.compile(
        r"\b((?:(?:Unit|Apt|Apartment|Suite|Lot)[ \t]+\d+[A-Za-z]?(?:,[ \t]*|[ \t]*/[ \t]*|[ \t]+))?"
        r"\d+[A-Za-z]?(?:[ \t]*/[ \t]*\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?|[ \t]*-[ \t]*\d+[A-Za-z]?)?"
        r"[ \t]+[A-Z][A-Za-z0-9'\- ]{1,35}?[ \t]+(?:" + STREET_TYPES + r")\.?"
        r"(?:,[ \t]*(" + suburb_word + r"(?:[ \t]+" + suburb_word + r"){0,2}))?"
        r"(?:,?[ \t]+(" + AU_STATE_PATTERN + r")(?:[ \t]+\d{4})?)?)\b"
    )
    m = addr_re.search(text)
    title: str | None = None
    suburb: str | None = None
    state: str | None = None

    if m:
        full_addr = re.sub(r"\s+", " ", m.group(1)).strip(" ,")
        title = full_addr
        if m.group(2):
            suburb = m.group(2).strip(" ,").title()
        if m.group(3):
            state = m.group(3).upper()

    # Fallback suburb + state + postcode pattern anywhere in text (e.g. "South Yarra VIC 3141")
    if not suburb or not state:
        loc_re = re.compile(
            r"(?:^|[,\n|•·])[ \t]*(" + suburb_word + r"(?:[ \t]+" + suburb_word + r"){0,2})"
            r",?[ \t]+(" + AU_STATE_PATTERN + r")[ \t]+(\d{4})\b"
        )
        lm = loc_re.search(text)
        if lm:
            if not suburb:
                suburb = lm.group(1).strip().title()
            if not state:
                state = lm.group(2).upper()

    return title, suburb, state


def _extract_from_text(text: str) -> dict[str, Any]:
    """Extract structured apartment fields from free-form Australian listing text."""
    extracted: dict[str, Any] = {}

    # Address / Suburb / State
    addr_title, suburb, state = _extract_address_and_location(text)
    if addr_title:
        extracted["title"] = addr_title
    if suburb:
        extracted["suburb"] = suburb
    if state:
        extracted["state"] = state

    # Asking price
    asking_price, asking_display = _extract_asking_price(text)
    if asking_price is not None:
        extracted["asking_price"] = asking_price
        extracted["our_offer"] = asking_price
    if asking_display:
        extracted["asking_price_display"] = asking_display

    # Bedrooms / Bathrooms / Parking
    bed_match = re.search(
        r"(?:(\d+)\s*(?:bed(?:room)?s?|br)\b|bed(?:room)?s?\s*[:\-]\s*(\d+))",
        text,
        re.IGNORECASE,
    )
    if bed_match:
        extracted["bedrooms"] = int(bed_match.group(1) or bed_match.group(2))
    elif re.search(r"\bstudio\b", text, re.IGNORECASE):
        extracted["bedrooms"] = 0
        extracted["property_type"] = "Studio"

    bath_match = re.search(
        r"(?:(\d+)\s*(?:bath(?:room)?s?)\b|bath(?:room)?s?\s*[:\-]\s*(\d+))",
        text,
        re.IGNORECASE,
    )
    if bath_match:
        extracted["bathrooms"] = int(bath_match.group(1) or bath_match.group(2))

    car_match = re.search(
        r"(?:(\d+)\s*(?:car(?:\s*spaces?)?|parking(?:\s*spaces?)?|garages?)\b|"
        r"(?:parking|car\s*spaces?)\s*[:\-]\s*(\d+))",
        text,
        re.IGNORECASE,
    )
    if car_match:
        extracted["parking"] = int(car_match.group(1) or car_match.group(2))

    # Internal sqm
    internal_sqm_match = re.search(
        r"(?:internal(?:\s*area|\s*size)?\s*[:\-~approx.\s]*)(\d{2,4})\s*(?:m²|m2|sqm|sq\.?\s*m)",
        text,
        re.IGNORECASE,
    )
    if not internal_sqm_match:
        internal_sqm_match = re.search(
            r"\b(\d{2,4})\s*(?:m²|m2|sqm|sq\.?\s*m|square\s*met(?:re|er)s?)\b",
            text,
            re.IGNORECASE,
        )
    if internal_sqm_match:
        sqm_val = int(internal_sqm_match.group(1))
        if 15 <= sqm_val <= 2000:
            extracted["internal_sqm"] = sqm_val

    # Property type
    if "property_type" not in extracted:
        ptype_match = re.search(
            r"\b(Apartment|Townhouse|Penthouse|Studio|Unit|Villa|House|Terrace|Duplex)\b",
            text,
            re.IGNORECASE,
        )
        if ptype_match:
            extracted["property_type"] = ptype_match.group(1).title()

    # Weekly rent & rental yield
    weekly_rent = _extract_weekly_rent(text)
    if weekly_rent is not None:
        extracted["weekly_rent_estimate"] = weekly_rent

    yield_match = re.search(
        r"(?:(?:gross|est(?:imated)?|rental)\s*yield|yield)[^\d\n]{0,20}(\d+(?:\.\d+)?)\s*%",
        text,
        re.IGNORECASE,
    )
    if yield_match:
        y_val = float(yield_match.group(1))
        if 0.5 <= y_val <= 25.0:
            extracted["estimated_rental_yield"] = round(y_val, 2)

    if weekly_rent and extracted.get("asking_price"):
        computed_yield = round((weekly_rent * 52.0 / extracted["asking_price"]) * 100.0, 2)
        if 0.5 <= computed_yield <= 25.0:
            extracted["estimated_rental_yield"] = computed_yield

    # Outgoing fees (annualized)
    body_corp = _extract_annual_fee(
        text,
        r"body\s*corp(?:orate)?(?:\s*fees?)?|strata(?:\s*(?:levies|levy|fees?))?|"
        r"owners?\s*corp(?:oration)?(?:\s*fees?)?|\boc\s*fees?",
    )
    if body_corp is not None:
        extracted["body_corp_annual"] = body_corp

    council = _extract_annual_fee(text, r"council(?:\s*(?:rates?|fees?))?")
    if council is not None:
        extracted["council_fees_annual"] = council

    water = _extract_annual_fee(text, r"water(?:\s*(?:rates?|fees?))?")
    if water is not None:
        extracted["other_annual_fees"] = water

    # Agent phone & name
    phone_match = re.search(
        r"(?:\+?61\s*4|\b04)\d{2}[\s-]?\d{3}[\s-]?\d{3}\b|"
        r"(?:\+?61\s*[2378]|\b0[2378])[\s-]?\d{4}[\s-]?\d{4}\b",
        text,
    )
    if phone_match:
        extracted["agent_phone"] = re.sub(r"\s+", " ", phone_match.group(0)).strip()

    agent_match = re.search(
        r"(?i:listing[ \t]*agent|sales[ \t]*(?:agent|consultant)|agent|contact|listed[ \t]*by)"
        r"[ \t]*[:\-][ \t]*([A-Z][a-zA-Z'\-]+(?:[ \t]+[A-Z][a-zA-Z'\-]+){1,2})",
        text,
    )
    if agent_match:
        extracted["agent_name"] = agent_match.group(1).strip()

    return extracted


def _extract_from_json_ld(soup: BeautifulSoup) -> dict[str, Any]:
    extracted: dict[str, Any] = {}
    scripts = soup.find_all("script", attrs={"type": "application/ld+json"})

    def _visit(node: Any) -> None:
        if isinstance(node, list):
            for item in node:
                _visit(item)
            return
        if not isinstance(node, dict):
            return

        if "@graph" in node:
            _visit(node["@graph"])

        name = node.get("name")
        if isinstance(name, str) and len(name.strip()) > 3 and "title" not in extracted:
            extracted["title"] = name.strip()

        image = node.get("image")
        if "image_url" not in extracted:
            if isinstance(image, str) and image.startswith("http"):
                extracted["image_url"] = image
            elif isinstance(image, list) and image and isinstance(image[0], str):
                extracted["image_url"] = image[0]
            elif isinstance(image, dict) and isinstance(image.get("url"), str):
                extracted["image_url"] = image["url"]

        address = node.get("address")
        if isinstance(address, dict):
            street = address.get("streetAddress")
            locality = address.get("addressLocality")
            region = address.get("addressRegion")
            if isinstance(street, str) and street.strip():
                if isinstance(locality, str) and locality.strip():
                    extracted["title"] = f"{street.strip()}, {locality.strip()}"
                else:
                    extracted["title"] = street.strip()
            if isinstance(locality, str) and locality.strip():
                extracted["suburb"] = locality.strip().title()
            if isinstance(region, str) and region.strip().upper() in AU_STATES:
                extracted["state"] = region.strip().upper()

        for key, target in (
            ("numberOfBedrooms", "bedrooms"),
            ("numberOfRooms", "bedrooms"),
            ("numberOfBathroomsTotal", "bathrooms"),
        ):
            val = node.get(key)
            if target not in extracted and isinstance(val, (int, float)):
                extracted[target] = int(val)

        floor_size = node.get("floorSize")
        if "internal_sqm" not in extracted:
            if isinstance(floor_size, dict) and isinstance(floor_size.get("value"), (int, float)):
                extracted["internal_sqm"] = int(floor_size["value"])
            elif isinstance(floor_size, (int, float)):
                extracted["internal_sqm"] = int(floor_size)

        offers = node.get("offers")
        if isinstance(offers, dict):
            price = offers.get("price")
            if isinstance(price, (int, float)) and price >= 50_000:
                extracted["asking_price"] = round(float(price), 2)
                extracted["our_offer"] = round(float(price), 2)
            elif isinstance(price, str):
                parsed_price = _parse_dollar_value(price)
                if parsed_price and parsed_price >= 50_000:
                    extracted["asking_price"] = round(parsed_price, 2)
                    extracted["our_offer"] = round(parsed_price, 2)

    for script in scripts:
        raw_json = script.string or script.get_text()
        if not raw_json or not raw_json.strip():
            continue
        try:
            parsed_json = json.loads(raw_json)
            _visit(parsed_json)
        except json.JSONDecodeError:
            continue

    return extracted


def _list_populated_fields(data: ImportPrefillData) -> list[str]:
    dumped = data.model_dump()
    return [
        k
        for k, v in dumped.items()
        if v is not None and k not in ("source", "listing_url")
    ]


def parse_listing_text(text: str, url: str | None = None) -> ImportResponse:
    """Parse pasted listing text (optionally combined with a URL) into prefill data."""
    url_info = parse_realestate_url(url) if url else {}
    text_info = _extract_from_text(text)

    merged: dict[str, Any] = {
        "source": "realestate" if (url_info.get("is_realestate") or url) else "manual",
        "listing_url": url_info.get("listing_url"),
        "property_type": text_info.get("property_type") or url_info.get("property_type") or "Apartment",
        "suburb": text_info.get("suburb") or url_info.get("suburb"),
        "state": text_info.get("state") or url_info.get("state"),
        "title": text_info.get("title") or url_info.get("suggested_title"),
    }

    for key in (
        "bedrooms",
        "bathrooms",
        "parking",
        "internal_sqm",
        "asking_price",
        "asking_price_display",
        "our_offer",
        "estimated_rental_yield",
        "weekly_rent_estimate",
        "body_corp_annual",
        "council_fees_annual",
        "other_annual_fees",
        "agent_name",
        "agent_phone",
    ):
        if key in text_info:
            merged[key] = text_info[key]

    # Fallback title to first meaningful line if still missing
    if not merged.get("title"):
        for line in text.splitlines():
            clean_line = line.strip()
            if len(clean_line) >= 6 and not clean_line.startswith("$"):
                merged["title"] = clean_line[:140]
                break

    prefill = ImportPrefillData(**merged)
    fields = _list_populated_fields(prefill)

    if len(fields) >= 3:
        message = f"Parsed {len(fields)} fields from listing text. Review and adjust any figures before saving."
    elif fields:
        message = f"Extracted {len(fields)} field(s) from text. Fill in any remaining details below."
    else:
        message = "Could not detect structured listing fields from the pasted text. Please enter details manually."

    return ImportResponse(
        status="parsed",
        message=message,
        extracted_fields=fields,
        data=prefill,
    )


async def scrape_realestate_url(url: str) -> ImportResponse:
    """Parse a realestate.com.au URL and attempt to scrape listing metadata gracefully."""
    url_info = parse_realestate_url(url)
    base_data: dict[str, Any] = {
        "source": "realestate" if url_info["is_realestate"] else "manual",
        "listing_url": url_info["listing_url"],
        "property_type": url_info["property_type"] or "Apartment",
        "suburb": url_info["suburb"],
        "state": url_info["state"],
        "title": url_info["suggested_title"],
    }

    target_url = url_info["listing_url"]
    if not target_url:
        prefill = ImportPrefillData(**base_data)
        return ImportResponse(
            status="url_only",
            message="Please enter a valid listing URL.",
            extracted_fields=_list_populated_fields(prefill),
            data=prefill,
        )

    blocked_reason: str | None = None
    html_text: str | None = None

    try:
        async with httpx.AsyncClient(
            headers=BROWSER_HEADERS,
            timeout=8.0,
            follow_redirects=True,
        ) as client:
            resp = await client.get(target_url)

        if resp.status_code in (401, 403, 429, 503):
            blocked_reason = f"Listing site returned HTTP {resp.status_code} (bot protection)."
        elif resp.status_code != 200:
            blocked_reason = f"Listing site returned HTTP {resp.status_code}."
        else:
            body_lower = resp.text.lower()
            if any(marker in body_lower for marker in BOT_CHALLENGE_MARKERS):
                blocked_reason = "Listing site served an anti-bot challenge page."
            elif len(resp.text.strip()) < 300:
                blocked_reason = "Listing site returned minimal HTML content."
            else:
                html_text = resp.text
    except httpx.TimeoutException:
        blocked_reason = "Timed out trying to reach the listing page."
    except httpx.HTTPError:
        blocked_reason = "Could not connect to the listing page."

    if blocked_reason or not html_text:
        prefill = ImportPrefillData(**base_data)
        return ImportResponse(
            status="url_only",
            message=(
                f"{blocked_reason or 'Automated fetch was blocked.'} "
                "We pre-filled details from the URL — paste the listing text or enter the remaining figures below."
            ),
            extracted_fields=_list_populated_fields(prefill),
            data=prefill,
        )

    soup = BeautifulSoup(html_text, "html.parser")
    json_ld_info = _extract_from_json_ld(soup)

    og_info: dict[str, Any] = {}
    og_title = soup.find("meta", attrs={"property": "og:title"})
    og_desc = soup.find("meta", attrs={"property": "og:description"})
    og_image = soup.find("meta", attrs={"property": "og:image"})

    if og_title and og_title.get("content"):
        cleaned_og = re.sub(
            r"\s*[-|]\s*realestate\.com\.au.*$", "", str(og_title["content"]), flags=re.IGNORECASE
        ).strip()
        if cleaned_og:
            og_info["title"] = cleaned_og
    if og_image and og_image.get("content"):
        img_url = str(og_image["content"]).strip()
        if img_url.startswith("http"):
            og_info["image_url"] = img_url

    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()
    visible_text = "\n".join(
        part
        for part in [
            og_title.get("content", "") if og_title else "",
            og_desc.get("content", "") if og_desc else "",
            soup.get_text(separator="\n", strip=True)[:25_000],
        ]
        if part
    )
    text_info = _extract_from_text(visible_text)

    merged = dict(base_data)
    # Apply in increasing order of trustworthiness: text heuristics -> OG tags -> JSON-LD
    for layer in (text_info, og_info, json_ld_info):
        for k, v in layer.items():
            if v is not None:
                merged[k] = v

    # Ensure our_offer defaults to asking_price if asking_price was scraped
    if merged.get("asking_price") and not merged.get("our_offer"):
        merged["our_offer"] = merged["asking_price"]

    prefill = ImportPrefillData(**merged)
    fields = _list_populated_fields(prefill)

    scraped_signals = {
        k
        for k in (
            "asking_price",
            "bedrooms",
            "bathrooms",
            "image_url",
            "body_corp_annual",
            "council_fees_annual",
            "internal_sqm",
        )
        if getattr(prefill, k) is not None
    }

    if not scraped_signals and prefill.title == url_info["suggested_title"]:
        return ImportResponse(
            status="url_only",
            message=(
                "The page did not expose listing details directly. "
                "URL info was pre-filled — paste the listing text or enter the remaining figures below."
            ),
            extracted_fields=fields,
            data=prefill,
        )

    if "asking_price" in scraped_signals and len(scraped_signals) >= 2:
        return ImportResponse(
            status="scraped",
            message=f"Imported {len(fields)} fields from the listing page. Review and save when ready.",
            extracted_fields=fields,
            data=prefill,
        )

    return ImportResponse(
        status="partial",
        message=(
            f"Partially imported {len(fields)} fields from the listing page. "
            "Fill in any missing figures (like body corp or council rates) before saving."
        ),
        extracted_fields=fields,
        data=prefill,
    )
