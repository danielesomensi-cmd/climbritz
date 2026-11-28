"""GEN-3: one row per generated problem — the generation log + its feedback.

Every roll of ``POST /api/climbs/generate`` is recorded here so the
generator can be measured and tuned on what people actually do with its
output: was the roll saved (``saved_climb_uuid``), and what did the climber
think (``rating`` 👍/👎, ``perceived_difficulty`` vs the intended grade).

Feedback lives on the generation row itself (one opinion per roll — the
roll is shown to exactly one person) rather than in a second table.

``user_id`` is nullable: generating is public (guest mode). A guest's roll
gets its owner when they sign in to save it. Lives in the app DB.
"""

import uuid as uuid_lib
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)

from app.core.database import Base

RATINGS = ("up", "down")
PERCEIVED_DIFFICULTIES = ("too_easy", "right", "too_hard")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ProblemGeneration(Base):
    __tablename__ = "problem_generations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid_lib.uuid4()))
    user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True
    )
    # Request filters.
    angle = Column(Integer, nullable=False)
    grade_min = Column(Integer, nullable=False)
    grade_max = Column(Integer, nullable=False)
    moves = Column(String(10), nullable=False, default="any")
    # What the generator produced (frames = exact BoardLib encoding).
    seed_climb_uuid = Column(String(36), nullable=False)
    frames = Column(Text, nullable=False)
    swapped_count = Column(Integer, nullable=False)
    estimated_difficulty = Column(Float, nullable=True)
    grade_drift = Column(Float, nullable=True)
    checks_passed = Column(Boolean, nullable=False, default=True)
    # Outcome signals.
    saved_climb_uuid = Column(String(36), nullable=True)
    rating = Column(String(4), nullable=True)                 # RATINGS
    perceived_difficulty = Column(String(10), nullable=True)  # PERCEIVED_DIFFICULTIES
    feedback_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (
        Index("ix_problem_generations_user", "user_id"),
        Index("ix_problem_generations_saved_climb", "saved_climb_uuid"),
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<ProblemGeneration id={self.id} seed={self.seed_climb_uuid}>"
