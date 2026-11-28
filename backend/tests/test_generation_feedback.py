"""GEN-3: generation log, feedback endpoint, save link, account erasure."""

from __future__ import annotations

import os
import uuid as uuid_lib
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.main import app
from app.models.problem_generation import ProblemGeneration
from app.models.user import User
from app.models.user_generated_climb import UserGeneratedClimb
from app.services import account_service, generation_log_service
from conftest import TestingSessionLocal

client = TestClient(app)

FIXTURE_DB = os.path.join(os.path.dirname(__file__), "fixtures", "test_kilter_a026.db")
MAIN = {"angle": 40, "grade_min": 20, "grade_max": 20, "moves": "any"}


@pytest.fixture(autouse=True)
def mock_boardlib_db():
    with patch("app.services.climb_service.get_settings") as mock, patch(
        "app.services.grade_model_service.get_settings"
    ) as model_settings:
        mock.return_value.boardlib_db_path = FIXTURE_DB
        model_settings.return_value.boardlib_db_path = FIXTURE_DB
        yield


@pytest.fixture(autouse=True)
def deterministic_name():
    with patch(
        "app.services.my_climbs_service.problem_name_service.propose_problem_name",
        return_value="Test Problem Name",
    ):
        yield


@pytest.fixture(autouse=True)
def clean_tables():
    db = TestingSessionLocal()
    db.query(ProblemGeneration).delete()
    db.query(UserGeneratedClimb).delete()
    db.commit()
    db.close()
    yield


def _user() -> str:
    db = TestingSessionLocal()
    user = User(
        id=str(uuid_lib.uuid4()),
        clerk_id=f"user_test_{uuid_lib.uuid4().hex[:8]}",
    )
    db.add(user)
    db.commit()
    uid = user.id
    db.close()
    return uid


def _row(generation_id: str) -> ProblemGeneration:
    db = TestingSessionLocal()
    row = db.get(ProblemGeneration, generation_id)
    db.expunge(row)
    db.close()
    return row


def _generate(headers: dict | None = None) -> dict:
    resp = client.post("/api/climbs/generate", json=MAIN, headers=headers or {})
    assert resp.status_code == 200, resp.text
    return resp.json()


def _frames(body: dict) -> str:
    return generation_log_service.encode_frames(body["holds"])


class TestGenerationLog:
    def test_guest_roll_is_recorded(self):
        body = _generate()
        row = _row(body["meta"]["generation_id"])
        assert row.user_id is None
        assert (row.angle, row.grade_min, row.grade_max, row.moves) == (40, 20, 20, "any")
        assert row.seed_climb_uuid == body["meta"]["seed_uuid"]
        assert row.swapped_count == body["meta"]["swapped_count"]
        assert row.frames == _frames(body)
        assert row.rating is None and row.saved_climb_uuid is None

    def test_signed_in_roll_carries_the_user(self):
        uid = _user()
        body = _generate({"X-User-ID": uid})
        assert _row(body["meta"]["generation_id"]).user_id == uid

    def test_generation_still_works_when_the_log_write_fails(self):
        with patch(
            "app.services.generation_log_service.ProblemGeneration",
            side_effect=OperationalError("insert", {}, Exception("disk full")),
        ):
            body = _generate()
        assert body["meta"]["generation_id"] is None
        assert body["meta"]["swapped_count"] >= 2

    def test_encode_frames(self):
        holds = [
            {"placement_id": 1, "role": "start"},
            {"placement_id": 2, "role": "middle"},
            {"placement_id": 3, "role": "finish"},
            {"placement_id": 4, "role": "foot_only"},
        ]
        assert generation_log_service.encode_frames(holds) == "p1r12p2r13p3r14p4r15"


class TestFeedback:
    def _url(self, generation_id: str) -> str:
        return f"/api/climbs/generations/{generation_id}/feedback"

    def test_guest_can_rate_and_updates_are_partial(self):
        gid = _generate()["meta"]["generation_id"]
        resp = client.put(self._url(gid), json={"rating": "up"})
        assert resp.status_code == 200
        assert resp.json() == {
            "generation_id": gid, "rating": "up", "perceived_difficulty": None,
        }
        # A second call with only the other key keeps the rating.
        resp = client.put(self._url(gid), json={"perceived_difficulty": "too_hard"})
        assert resp.json()["rating"] == "up"
        assert resp.json()["perceived_difficulty"] == "too_hard"
        row = _row(gid)
        assert row.rating == "up" and row.perceived_difficulty == "too_hard"
        assert row.feedback_at is not None

    def test_explicit_null_clears_one_answer(self):
        gid = _generate()["meta"]["generation_id"]
        client.put(self._url(gid), json={"rating": "down", "perceived_difficulty": "right"})
        resp = client.put(self._url(gid), json={"rating": None})
        assert resp.json()["rating"] is None
        assert resp.json()["perceived_difficulty"] == "right"

    def test_unknown_generation_is_404(self):
        resp = client.put(self._url(str(uuid_lib.uuid4())), json={"rating": "up"})
        assert resp.status_code == 404

    @pytest.mark.parametrize(
        "payload", [{"rating": "meh"}, {"perceived_difficulty": "impossible"}]
    )
    def test_invalid_values_rejected(self, payload):
        gid = _generate()["meta"]["generation_id"]
        assert client.put(self._url(gid), json=payload).status_code == 422


class TestSaveLink:
    def _save(self, uid: str, body: dict, generation_id: str | None) -> dict:
        payload = {
            "frames": _frames(body),
            "angle": 40,
            "seed_climb_uuid": body["meta"]["seed_uuid"],
        }
        if generation_id is not None:
            payload["generation_id"] = generation_id
        resp = client.post("/api/my-climbs", json=payload, headers={"X-User-ID": uid})
        assert resp.status_code == 201, resp.text
        return resp.json()

    def test_saving_links_a_guest_roll_and_gives_it_an_owner(self):
        uid = _user()
        body = _generate()  # generated signed-out, saved after sign-in
        gid = body["meta"]["generation_id"]
        saved = self._save(uid, body, gid)
        row = _row(gid)
        assert row.saved_climb_uuid == saved["uuid"] and row.user_id == uid

    def test_detail_exposes_generation_and_feedback(self):
        uid = _user()
        body = _generate({"X-User-ID": uid})
        gid = body["meta"]["generation_id"]
        saved = self._save(uid, body, gid)
        client.put(f"/api/climbs/generations/{gid}/feedback", json={"rating": "up"})
        detail = client.get(
            f"/api/my-climbs/{saved['uuid']}", headers={"X-User-ID": uid}
        ).json()
        assert detail["generation_id"] == gid
        assert detail["feedback"] == {"rating": "up", "perceived_difficulty": None}

    def test_detail_without_a_roll_has_no_generation(self):
        uid = _user()
        saved = self._save(uid, _generate(), None)
        detail = client.get(
            f"/api/my-climbs/{saved['uuid']}", headers={"X-User-ID": uid}
        ).json()
        assert detail["generation_id"] is None and detail["feedback"] is None

    def test_unknown_generation_id_never_fails_the_save(self):
        uid = _user()
        saved = self._save(uid, _generate(), str(uuid_lib.uuid4()))
        assert saved["uuid"]

    def test_someone_elses_roll_is_not_taken_over(self):
        owner, other = _user(), _user()
        body = _generate({"X-User-ID": owner})
        gid = body["meta"]["generation_id"]
        self._save(other, body, gid)
        row = _row(gid)
        assert row.user_id == owner and row.saved_climb_uuid is None

    def test_a_roll_is_linked_only_once(self):
        uid = _user()
        body = _generate({"X-User-ID": uid})
        gid = body["meta"]["generation_id"]
        first = self._save(uid, body, gid)
        self._save(uid, body, gid)
        assert _row(gid).saved_climb_uuid == first["uuid"]


def test_account_erasure_deletes_the_users_generations():
    uid = _user()
    mine = _generate({"X-User-ID": uid})["meta"]["generation_id"]
    guest = _generate()["meta"]["generation_id"]
    db = TestingSessionLocal()
    counts = account_service.delete_user_account(db, uid)
    assert counts["problem_generations"] == 1
    assert db.get(ProblemGeneration, mine) is None
    assert db.get(ProblemGeneration, guest) is not None
    db.close()
