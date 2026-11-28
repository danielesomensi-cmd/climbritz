"""GEN-3: problem_generations — generation log + feedback on generated problems.

One row per roll of POST /api/climbs/generate (filters, seed, produced
frames, the generator's own quality scores) plus the outcome signals used to
tune the generator: saved_climb_uuid (the roll was saved as a My Problem),
rating (up/down) and perceived_difficulty (too_easy/right/too_hard).

user_id is nullable — generating is public (guest mode).

Purely additive: a new table, no change to existing ones. Downgrade drops it.

Revision ID: 007
Revises: 006
Create Date: 2026-11-28
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "007"
down_revision: Union[str, None] = "006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "problem_generations",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=True),
        sa.Column("angle", sa.Integer(), nullable=False),
        sa.Column("grade_min", sa.Integer(), nullable=False),
        sa.Column("grade_max", sa.Integer(), nullable=False),
        sa.Column("moves", sa.String(10), nullable=False, server_default="any"),
        sa.Column("seed_climb_uuid", sa.String(36), nullable=False),
        sa.Column("frames", sa.Text(), nullable=False),
        sa.Column("swapped_count", sa.Integer(), nullable=False),
        sa.Column("estimated_difficulty", sa.Float(), nullable=True),
        sa.Column("grade_drift", sa.Float(), nullable=True),
        sa.Column(
            "checks_passed", sa.Boolean(), nullable=False, server_default=sa.true()
        ),
        sa.Column("saved_climb_uuid", sa.String(36), nullable=True),
        sa.Column("rating", sa.String(4), nullable=True),
        sa.Column("perceived_difficulty", sa.String(10), nullable=True),
        sa.Column("feedback_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index(
        op.f("ix_problem_generations_user"),
        "problem_generations",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_problem_generations_saved_climb"),
        "problem_generations",
        ["saved_climb_uuid"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_problem_generations_saved_climb"),
        table_name="problem_generations",
    )
    op.drop_index(
        op.f("ix_problem_generations_user"), table_name="problem_generations"
    )
    op.drop_table("problem_generations")
