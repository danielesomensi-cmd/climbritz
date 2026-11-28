"""GEN-3: generation log + feedback on generated problems.

Thin persistence layer over ``ProblemGeneration``. Recording a roll and
linking a save are **best-effort**: they must never fail or slow down the
thing the user actually asked for (a problem, a save), so they swallow DB
errors and report ``None`` / ``False`` instead.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.problem_generation import ProblemGeneration

logger = logging.getLogger(__name__)

_ROLE_IDS = {"start": 12, "middle": 13, "finish": 14, "foot_only": 15}


def encode_frames(holds: list[dict]) -> str:
    """``[{placement_id, role}]`` → BoardLib ``p{id}r{role_id}`` string."""
    return "".join(f"p{h['placement_id']}r{_ROLE_IDS[h['role']]}" for h in holds)


def record_generation(
    db: Session,
    *,
    user_id: Optional[str],
    angle: int,
    grade_min: int,
    grade_max: int,
    moves: str,
    seed_climb_uuid: str,
    holds: list[dict],
    swapped_count: int,
    estimated_difficulty: Optional[float],
    grade_drift: Optional[float],
    checks_passed: bool,
) -> Optional[str]:
    """Store one roll. Returns its id, or None if it could not be stored."""
    try:
        row = ProblemGeneration(
            user_id=user_id,
            angle=angle,
            grade_min=grade_min,
            grade_max=grade_max,
            moves=moves,
            seed_climb_uuid=seed_climb_uuid,
            frames=encode_frames(holds),
            swapped_count=swapped_count,
            estimated_difficulty=estimated_difficulty,
            grade_drift=grade_drift,
            checks_passed=checks_passed,
        )
        db.add(row)
        db.commit()
        return row.id
    except (SQLAlchemyError, KeyError) as exc:
        db.rollback()
        logger.warning("Could not record generation: %s", exc)
        return None


def set_feedback(
    db: Session, *, generation_id: str, changes: dict
) -> Optional[ProblemGeneration]:
    """Apply ``changes`` (any of ``rating`` / ``perceived_difficulty``; a
    None value clears the field). Returns the row, or None if unknown."""
    row = db.get(ProblemGeneration, generation_id)
    if row is None:
        return None
    for field in ("rating", "perceived_difficulty"):
        if field in changes:
            setattr(row, field, changes[field])
    row.feedback_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return row


def link_saved_climb(
    db: Session, *, generation_id: Optional[str], climb_uuid: str, user_id: str
) -> bool:
    """Mark a roll as saved. A guest's roll gets its owner here. A roll that
    belongs to someone else, or is already linked, is left untouched."""
    if not generation_id:
        return False
    try:
        row = db.get(ProblemGeneration, generation_id)
        if row is None or row.saved_climb_uuid is not None:
            return False
        if row.user_id is not None and row.user_id != user_id:
            return False
        row.saved_climb_uuid = climb_uuid
        row.user_id = user_id
        db.commit()
        return True
    except SQLAlchemyError as exc:
        db.rollback()
        logger.warning("Could not link generation %s: %s", generation_id, exc)
        return False


def get_for_saved_climb(
    db: Session, *, climb_uuid: str
) -> Optional[ProblemGeneration]:
    """The roll a saved problem came from, if it was recorded."""
    return (
        db.query(ProblemGeneration)
        .filter(ProblemGeneration.saved_climb_uuid == climb_uuid)
        .order_by(ProblemGeneration.created_at.desc())
        .first()
    )
