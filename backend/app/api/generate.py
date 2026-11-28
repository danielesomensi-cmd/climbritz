"""A026 — Problem Generator (Remix) API.

POST /api/climbs/generate  → remix a fresh problem from the matching pool.

Thin layer: build the pool with the SAME ``_build_search_filters`` path
Discovery uses, then hand injected hold data (and the corpus-learned grade
model for the angle) to the pure ``problem_generator.remix``. Ephemeral —
the problem itself is not saved, but each roll is recorded in
``problem_generations`` (GEN-3) so it can receive feedback:

PUT /api/climbs/generations/{id}/feedback  → 👍/👎 + perceived difficulty.

Public: no account needed to generate or to give feedback (guest mode —
sign-in is only asked when saving). The roll's unguessable id is the only
handle on it. The caller's id, when present, is stored on the roll.
"""

import logging
import random

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db

from app.core.deps import get_optional_user_id
from app.schemas.generate import (
    GenerateMeta,
    GenerateRequest,
    GenerateResponse,
    GenerationFeedbackRequest,
    GenerationFeedbackResponse,
)
from app.services import (
    generation_log_service,
    grade_model_service,
    problem_generator,
)
from app.services.climb_service import (
    count_matching_climbs,
    get_holds_for_climbs,
    search_climbs,
)
from app.services.problem_generator import (
    CannotGenerateError,
    GeneratorConfig,
    PoolTooSmallError,
)

router = APIRouter()
logger = logging.getLogger(__name__)

# Module-level defaults (Phase-0-derived; live in GeneratorConfig).
CONFIG = GeneratorConfig()

_TOO_SMALL_DETAIL = (
    "Not enough source problems for these filters. Loosen the grade range, "
    "move count, or angle and try again."
)


@router.post("/generate", response_model=GenerateResponse)
def generate(
    payload: GenerateRequest,
    current_user_id: str | None = Depends(get_optional_user_id),
    db: Session = Depends(get_db),
):
    """Generate a remixed problem from real climbs matching the filters.

    422 when the matching pool is too small (``< min_pool_size``) or when no
    seed can yield the required ≥2 swaps.
    """
    filter_kwargs = dict(
        angle=payload.angle,
        grade_min=payload.grade_min,
        grade_max=payload.grade_max,
        min_ascents=CONFIG.min_ascents,
        moves=payload.moves,
    )

    # Pool guard — count ignores the sample limit, so it's the true pool size.
    if count_matching_climbs(**filter_kwargs) < CONFIG.min_pool_size:
        raise HTTPException(status_code=422, detail=_TOO_SMALL_DETAIL)

    # Sample the pool: the most-climbed problems always lead (the most
    # "real" seeds), topped up with a random draw from the whole matching
    # set so rolls aren't always remixes of the same classics.
    climbs = search_climbs(
        sort="popularity", limit=CONFIG.popular_limit, **filter_kwargs
    )
    seen = {c["uuid"] for c in climbs}
    for c in search_climbs(sort="random", limit=CONFIG.sample_limit, **filter_kwargs):
        if len(climbs) >= CONFIG.sample_limit:
            break
        if c["uuid"] not in seen:
            seen.add(c["uuid"])
            climbs.append(c)
    holds_map = get_holds_for_climbs([c["uuid"] for c in climbs])
    difficulty = {c["uuid"]: c["difficulty"] for c in climbs}
    pool = [
        {
            "uuid": c["uuid"],
            "ascensionist_count": c["ascensionist_count"],
            "is_nomatch": c["is_nomatch"],
            "holds": holds_map.get(c["uuid"], []),
        }
        for c in climbs
    ]

    model = grade_model_service.get_grade_model(payload.angle)
    try:
        result = problem_generator.remix(
            pool,
            config=CONFIG,
            rng=random.Random(),
            grade_model=model.predict if model else None,
        )
    except (PoolTooSmallError, CannotGenerateError) as exc:
        raise HTTPException(status_code=422, detail=_TOO_SMALL_DETAIL) from exc

    drift = result["grade_drift"]
    estimated = (
        round(difficulty[result["seed_uuid"]] + drift, 1) if drift is not None else None
    )
    drift_rounded = None if drift is None else round(drift, 2)
    generation_id = generation_log_service.record_generation(
        db,
        user_id=current_user_id,
        angle=payload.angle,
        grade_min=payload.grade_min,
        grade_max=payload.grade_max,
        moves=payload.moves,
        seed_climb_uuid=result["seed_uuid"],
        holds=result["holds"],
        swapped_count=result["swapped_count"],
        estimated_difficulty=estimated,
        grade_drift=drift_rounded,
        checks_passed=result["checks_passed"],
    )
    logger.info(
        "generate angle=%s grades=%s-%s moves=%s pool=%d seed=%s swapped=%d "
        "drift=%s checks_passed=%s signed_in=%s",
        payload.angle, payload.grade_min, payload.grade_max, payload.moves,
        len(pool), result["seed_uuid"], result["swapped_count"],
        None if drift is None else round(drift, 2),
        result["checks_passed"], current_user_id is not None,
    )

    return GenerateResponse(
        holds=result["holds"],
        meta=GenerateMeta(
            seed_uuid=result["seed_uuid"],
            swapped_count=result["swapped_count"],
            estimated_difficulty=estimated,
            grade_drift=None if drift is None else round(drift, 2),
            checks_passed=result["checks_passed"],
            generation_id=generation_id,
            filters={
                "angle": payload.angle,
                "grade_min": payload.grade_min,
                "grade_max": payload.grade_max,
                "moves": payload.moves,
            },
        ),
    )


@router.put(
    "/generations/{generation_id}/feedback",
    response_model=GenerationFeedbackResponse,
)
def put_generation_feedback(
    generation_id: str,
    body: GenerationFeedbackRequest,
    db: Session = Depends(get_db),
):
    """Record what the climber thought of a generated problem. Partial:
    only the keys sent are changed (null clears). 404 for an unknown roll."""
    changes = {k: getattr(body, k) for k in body.model_fields_set}
    row = generation_log_service.set_feedback(
        db, generation_id=generation_id, changes=changes
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Generation not found")
    return GenerationFeedbackResponse(
        generation_id=row.id,
        rating=row.rating,
        perceived_difficulty=row.perceived_difficulty,
    )
