from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Apartment(Base):
    __tablename__ = "apartments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    suburb: Mapped[str | None] = mapped_column(String(120), nullable=True)
    state: Mapped[str | None] = mapped_column(String(20), nullable=True)
    source: Mapped[str] = mapped_column(String(30), default="manual", nullable=False)
    listing_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    property_type: Mapped[str | None] = mapped_column(
        String(60), default="Apartment", nullable=True
    )
    bedrooms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bathrooms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    parking: Mapped[int | None] = mapped_column(Integer, nullable=True)
    internal_sqm: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), default="considering", nullable=False
    )

    asking_price: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    asking_price_display: Mapped[str | None] = mapped_column(String(120), nullable=True)
    our_offer: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    estimated_rental_yield: Mapped[float] = mapped_column(
        Float, default=5.0, nullable=False
    )
    body_corp_annual: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    council_fees_annual: Mapped[float] = mapped_column(
        Float, default=0.0, nullable=False
    )
    other_annual_fees: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    management_fee_pct: Mapped[float] = mapped_column(
        Float, default=0.0, nullable=False
    )

    agent_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    agent_phone: Mapped[str | None] = mapped_column(String(60), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        server_default=func.now(),
        onupdate=_utcnow,
        nullable=False,
    )

    notes: Mapped[list["Note"]] = relationship(
        "Note",
        back_populates="apartment",
        order_by=lambda: (Note.created_at.desc(), Note.id.desc()),
        cascade="all, delete-orphan",
    )


class Note(Base):
    __tablename__ = "notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    apartment_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("apartments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    category: Mapped[str] = mapped_column(String(30), default="general", nullable=False)
    author: Mapped[str | None] = mapped_column(String(80), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        server_default=func.now(),
        onupdate=_utcnow,
        nullable=False,
    )

    apartment: Mapped["Apartment"] = relationship("Apartment", back_populates="notes")
