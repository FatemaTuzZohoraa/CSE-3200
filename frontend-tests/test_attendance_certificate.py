"""Quick check-in and the attendance-gated participation certificate."""

import requests

from helpers import API_URL, api_request, make_user_token


def _tok(user):
    return make_user_token(user["id"])


def _past_event(make_club, make_president, make_event):
    club = make_club(status="approved")
    president = make_president(club["id"])
    event = make_event(
        club_id=club["id"], start_in_hours=-5, duration_hours=2, deadline_in_hours=-6
    )
    return club, president, event


def _checkin(event, student, token):
    return api_request(
        "POST",
        f"/api/events/{event['id']}/attendance/quick-checkin",
        token=token,
        json={"code": student["email"].split("@")[0]},
    )


def test_quick_checkin_by_roll_and_refusals(
    db, make_club, make_president, make_event, make_student, make_registration
):
    _, president, event = _past_event(make_club, make_president, make_event)
    token = _tok(president)

    present = make_student()
    reg = make_registration(event["id"], present["id"], status="registered")
    status, body = _checkin(event, present, token)
    assert status == 200, f"check-in failed: {status} ({body})"
    with db.cursor() as cur:
        cur.execute(
            "SELECT status, attended_at FROM event_registrations WHERE id = %s",
            (reg["id"],),
        )
        row = cur.fetchone()
    assert row[0] == "attended"
    assert row[1] is not None

    pending = make_student()
    make_registration(event["id"], pending["id"], status="pending_payment")
    status, body = _checkin(event, pending, token)
    assert status == 409, f"pending_payment should be refused, got {status} ({body})"

    cancelled = make_student()
    make_registration(event["id"], cancelled["id"], status="cancelled")
    status, body = _checkin(event, cancelled, token)
    assert status == 409, f"cancelled should be refused, got {status} ({body})"


def test_certificate_requires_confirmed_attendance(
    make_club, make_president, make_event, make_student, make_registration
):
    _, president, event = _past_event(make_club, make_president, make_event)
    token = _tok(president)

    absent = make_student()
    make_registration(event["id"], absent["id"], status="registered")
    response = requests.get(
        f"{API_URL}/api/events/{event['id']}/certificate",
        headers={"Authorization": f"Bearer {_tok(absent)}"},
        timeout=30,
    )
    assert response.status_code == 403, (
        f"registered-but-absent should get 403, got {response.status_code}"
    )

    attended = make_student()
    make_registration(event["id"], attended["id"], status="registered")
    status, body = _checkin(event, attended, token)
    assert status == 200, f"check-in failed: {status} ({body})"

    response = requests.get(
        f"{API_URL}/api/events/{event['id']}/certificate",
        headers={"Authorization": f"Bearer {_tok(attended)}"},
        timeout=30,
    )
    assert response.status_code == 200, (
        f"attended student should get a certificate, got {response.status_code}"
    )
    assert response.headers.get("Content-Type", "").startswith("application/pdf")
    assert response.content.startswith(b"%PDF")
