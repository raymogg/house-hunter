def calculate_metrics(
    asking_price: float,
    our_offer: float,
    estimated_rental_yield: float,
    body_corp_annual: float,
    council_fees_annual: float,
    other_annual_fees: float = 0.0,
    management_fee_pct: float = 0.0,
) -> dict[str, float]:
    """Calculate rental income, outgoing fees, net take-home, and yield metrics."""
    asking = float(asking_price or 0.0)
    offer = float(our_offer or 0.0)
    rental_yield = float(estimated_rental_yield or 0.0)
    body_corp = float(body_corp_annual or 0.0)
    council = float(council_fees_annual or 0.0)
    other_fees = float(other_annual_fees or 0.0)
    mgmt_pct = float(management_fee_pct or 0.0)

    effective_price = offer if offer > 0 else asking

    gross_annual_rent = effective_price * (rental_yield / 100.0)
    gross_monthly_rent = gross_annual_rent / 12.0
    weekly_rent = gross_annual_rent / 52.0

    monthly_body_corp = body_corp / 12.0
    monthly_council_fees = council / 12.0
    monthly_other_fees = other_fees / 12.0
    monthly_management_fee = gross_monthly_rent * (mgmt_pct / 100.0)

    total_monthly_fees = (
        monthly_body_corp
        + monthly_council_fees
        + monthly_other_fees
        + monthly_management_fee
    )
    total_annual_fees = total_monthly_fees * 12.0

    net_monthly_takehome = gross_monthly_rent - total_monthly_fees
    net_annual_takehome = net_monthly_takehome * 12.0

    net_yield_pct = (
        (net_annual_takehome / effective_price * 100.0)
        if effective_price > 0
        else 0.0
    )
    fees_to_rent_pct = (
        (total_monthly_fees / gross_monthly_rent * 100.0)
        if gross_monthly_rent > 0
        else 0.0
    )

    if asking > 0 and offer > 0:
        discount_vs_asking = asking - offer
        discount_vs_asking_pct = (asking - offer) / asking * 100.0
    else:
        discount_vs_asking = 0.0
        discount_vs_asking_pct = 0.0

    return {
        "effective_price": round(effective_price, 2),
        "gross_annual_rent": round(gross_annual_rent, 2),
        "gross_monthly_rent": round(gross_monthly_rent, 2),
        "weekly_rent": round(weekly_rent, 2),
        "monthly_body_corp": round(monthly_body_corp, 2),
        "monthly_council_fees": round(monthly_council_fees, 2),
        "monthly_other_fees": round(monthly_other_fees, 2),
        "monthly_management_fee": round(monthly_management_fee, 2),
        "total_monthly_fees": round(total_monthly_fees, 2),
        "total_annual_fees": round(total_annual_fees, 2),
        "net_monthly_takehome": round(net_monthly_takehome, 2),
        "net_annual_takehome": round(net_annual_takehome, 2),
        "net_yield_pct": round(net_yield_pct, 2),
        "fees_to_rent_pct": round(fees_to_rent_pct, 2),
        "discount_vs_asking": round(discount_vs_asking, 2),
        "discount_vs_asking_pct": round(discount_vs_asking_pct, 2),
    }
