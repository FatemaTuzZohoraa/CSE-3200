"""DSW-approved club dissolution: events, history, and read-only access."""

import uuid

from helpers import (
    api_request,
    exists,
    goto,
    login_via_api,
    make_user_token,
    wait_testid,
)


def _tok(user):
    return make_user_token(user["id"])


def _pending_request(db, club_id, requested_by):
    with db.cursor() as cur:
        cur.execute(
            "INSERT INTO club_deletion_requests (club_id, requested_by, reason) "
            "VALUES (%s, %s, %s) RETURNING id",
            (club_id, requested_by, "ZZTEST dissolution reason"),
        )
        return cur.fetchone()[0]


def _dissolve(db, club, president, admin):
    req_id = _pending_request(db, club["id"], president["id"])
    status, body = api_request(
        "POST",
        f"/api/admin/deletion-requests/{req_id}/approve",
        token=_tok(admin),
        json={"comment": "ZZTEST approved"},
    )
    assert status == 200, f"approve failed: {status} ({body})"
    return body


def _event_row(db, event_id):
    with db.cursor() as cur:
        cur.execute(
            "SELECT status, cancellation_reason FROM events WHERE id = %s",
            (event_id,),
        )
        return cur.fetchone()


def _history_counts(db, event_id):
    with db.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM event_registrations WHERE event_id = %s",
            (event_id,),
        )
        registrations = cur.fetchone()[0]
        cur.execute(
            "SELECT COUNT(*) FROM payments p "
            "JOIN event_registrations r ON r.id = p.registration_id "
            "WHERE r.event_id = %s",
            (event_id,),
        )
        payments = cur.fetchone()[0]
    return registrations, payments


def test_solo_upcoming_event_cancelled_history_kept(
    db, make_club, make_president, make_event, make_student, make_registration, admin
):
    club = make_club(status="approved")
    president = make_president(club["id"])
    event = make_event(club_id=club["id"], start_in_hours=48)
    student = make_student()
    make_registration(
        event["id"],
        student["id"],
        status="registered",
        payment_method="bkash",
        transaction_id="ZZTEST" + uuid.uuid4().hex[:10].upper(),
        payment_status="success",
        amount=100,
    )

    before = _history_counts(db, event["id"])
    _dissolve(db, club, president, admin)

    assert _event_row(db, event["id"]) == ("cancelled", "club_dissolved")
    assert _history_counts(db, event["id"]) == before


def test_ended_event_is_untouched(
    db, make_club, make_president, make_event, admin
):
    club = make_club(status="approved")
    president = make_president(club["id"])
    event = make_event(
        club_id=club["id"], start_in_hours=-5, duration_hours=2, deadline_in_hours=-6
    )

    _dissolve(db, club, president, admin)

    assert _event_row(db, event["id"]) == ("published", None)


def test_collab_event_promotes_approved_cohost(
    db, make_club, make_president, make_event, admin
):
    primary = make_club(status="approved")
    president = make_president(primary["id"])
    cohost = make_club(status="approved")
    event = make_event(club_id=primary["id"])
    with db.cursor() as cur:
        cur.execute(
            "INSERT INTO event_clubs (event_id, club_id, is_primary) VALUES (%s, %s, FALSE)",
            (event["id"], cohost["id"]),
        )

    _dissolve(db, primary, president, admin)

    assert _event_row(db, event["id"]) == ("published", None)
    with db.cursor() as cur:
        cur.execute(
            "SELECT club_id, is_primary FROM event_clubs WHERE event_id = %s",
            (event["id"],),
        )
        flags = {row[0]: row[1] for row in cur.fetchall()}
    assert flags[cohost["id"]] is True
    assert flags[primary["id"]] is False


def test_collab_event_cancelled_when_cohost_not_approved(
    db, make_club, make_president, make_event, admin
):
    primary = make_club(status="approved")
    president = make_president(primary["id"])
    cohost = make_club(status="pending")
    event = make_event(club_id=primary["id"])
    with db.cursor() as cur:
        cur.execute(
            "INSERT INTO event_clubs (event_id, club_id, is_primary) VALUES (%s, %s, FALSE)",
            (event["id"], cohost["id"]),
        )

    _dissolve(db, primary, president, admin)

    assert _event_row(db, event["id"]) == ("cancelled", "club_dissolved")


def test_former_president_is_read_only(
    db, make_club, make_president, make_event, make_student, make_registration, admin
):
    club = make_club(status="approved", bkash_number="01700000000")
    president = make_president(club["id"])
    event = make_event(club_id=club["id"], fee=100)
    student = make_student()
    reg = make_registration(
        event["id"],
        student["id"],
        status="pending_payment",
        payment_method="bkash",
        transaction_id="ZZTEST" + uuid.uuid4().hex[:10].upper(),
        amount=100,
    )

    _dissolve(db, club, president, admin)
    token = _tok(president)

    status, body = api_request("GET", "/api/events/managed", token=token)
    assert status == 200, f"managed list failed: {status} ({body})"
    managed = {int(e["id"]): e for e in body["events"]}
    assert event["id"] in managed
    assert managed[event["id"]]["read_only"] is True

    status, body = api_request(
        "PATCH", f"/api/events/{event['id']}", token=token, json={"title": "ZZTEST nope"}
    )
    assert status == 403, f"PATCH should be forbidden, got {status} ({body})"

    status, body = api_request(
        "POST", f"/api/events/{event['id']}/cancel", token=token, json={}
    )
    assert status == 403, f"cancel should be forbidden, got {status} ({body})"

    status, body = api_request(
        "GET", f"/api/events/{event['id']}/registrations", token=token
    )
    assert status == 200, f"read-only registrations should work, got {status} ({body})"

    status, body = api_request(
        "POST",
        f"/api/events/{event['id']}/registrations/{reg['id']}/approve-payment",
        token=token,
        json={"payment_verified": True},
    )
    assert status == 403, f"approve-payment should be forbidden, got {status} ({body})"


def test_club_stays_dissolved_and_name_can_be_reused(
    db, make_club, make_president, admin
):
    club = make_club(status="approved")
    president = make_president(club["id"])

    _dissolve(db, club, president, admin)

    with db.cursor() as cur:
        cur.execute("SELECT status FROM clubs WHERE id = %s", (club["id"],))
        assert cur.fetchone()[0] == "dissolved"

    reused = make_club(name=club["name"], status="approved")
    assert reused["id"] != club["id"]
    assert reused["name"] == club["name"]


def test_ui_former_president_sees_cancelled_read_only(
    driver, db, make_club, make_president, make_event, admin
):
    club = make_club(status="approved")
    president = make_president(club["id"])
    event = make_event(club_id=club["id"], start_in_hours=48)
    _dissolve(db, club, president, admin)

    login_via_api(driver, president["email"], president["password"])
    goto(driver, "/manage-events")
    wait_testid(driver, "manage-events-page")
    wait_testid(driver, f"managed-event-{event['id']}")

    state = wait_testid(driver, f"managed-event-state-{event['id']}")
    assert state.text.strip().lower() == "cancelled"

    note = wait_testid(driver, f"managed-event-cancelled-note-{event['id']}")
    assert "cancelled because its organizing club has been dissolved" in note.text.lower()
    assert not exists(driver, f"managed-event-edit-{event['id']}")
    assert not exists(driver, f"managed-event-cancel-{event['id']}")


def test_ui_registered_student_sees_cancelled_note(
    driver, db, make_club, make_president, make_event, make_student, make_registration, admin
):
    club = make_club(status="approved")
    president = make_president(club["id"])
    event = make_event(club_id=club["id"], start_in_hours=48)
    student = make_student()
    reg = make_registration(event["id"], student["id"], status="registered")
    _dissolve(db, club, president, admin)

    login_via_api(driver, student["email"], student["password"])
    goto(driver, "/my-event-registrations")
    wait_testid(driver, "my-event-registrations-page")
    wait_testid(driver, f"my-reg-{reg['id']}")

    note = wait_testid(driver, f"my-reg-cancelled-note-{reg['id']}")
    assert "cancelled because its organizing club has been dissolved" in note.text.lower()
