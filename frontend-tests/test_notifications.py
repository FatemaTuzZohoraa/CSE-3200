"""Notification fan-out and read-state endpoints."""

import uuid
from datetime import datetime, timedelta, timezone

from helpers import api_request, make_user_token, wait_until


def _tok(user):
    return make_user_token(user["id"])


def _unread_notifications(token):
    status, body = api_request("GET", "/api/notifications", token=token)
    assert status == 200, f"list failed: {status} ({body})"
    return body["unread"], body["notifications"]


def test_event_creation_notifies_active_members_only(
    db, make_club, make_president, make_student, make_member
):
    club = make_club(status="approved")
    president = make_president(club["id"])
    member = make_student()
    make_member(club["id"], member["id"])
    inactive = make_student()
    make_member(club["id"], inactive["id"])
    outsider = make_student()
    with db.cursor() as cur:
        cur.execute(
            "UPDATE club_members SET left_at = NOW() "
            "WHERE club_id = %s AND user_id = %s",
            (club["id"], inactive["id"]),
        )

    title = f"ZZTEST Notify {uuid.uuid4().hex[:8]}"
    now = datetime.now(timezone.utc)
    start = now + timedelta(hours=48)
    status, body = api_request(
        "POST",
        "/api/events",
        token=_tok(president),
        json={
            "title": title,
            "venue": "ZZTEST Hall",
            "club_id": club["id"],
            "start_at": start.isoformat(),
            "end_at": (start + timedelta(hours=2)).isoformat(),
            "registration_deadline": (now + timedelta(hours=24)).isoformat(),
            "audience": "all_students",
        },
    )
    assert status == 201, f"event create failed: {status} ({body})"

    def _count(user_id):
        with db.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) FROM notifications WHERE user_id = %s AND title = %s",
                (user_id, f"New event: {title}"),
            )
            return cur.fetchone()[0]

    wait_until(lambda: _count(member["id"]) == 1)

    assert _count(president["id"]) == 1
    assert _count(outsider["id"]) == 0
    assert _count(inactive["id"]) == 0


def test_mark_one_read_then_read_all(
    db, make_student, make_notification
):
    student = make_student()
    token = _tok(student)
    first = make_notification(student["id"], title="ZZTEST first", type="club_event")
    make_notification(student["id"], title="ZZTEST second", type="club_event")
    make_notification(student["id"], title="ZZTEST third", type="club_event")

    unread, _ = _unread_notifications(token)
    assert unread == 3

    status, body = api_request(
        "PATCH", f"/api/notifications/{first['id']}/read", token=token
    )
    assert status == 200, f"mark one read failed: {status} ({body})"

    unread, _ = _unread_notifications(token)
    assert unread == 2

    with db.cursor() as cur:
        cur.execute(
            "SELECT is_read FROM notifications WHERE user_id = %s ORDER BY id",
            (student["id"],),
        )
        flags = [row[0] for row in cur.fetchall()]
    assert flags == [True, False, False]

    status, body = api_request("POST", "/api/notifications/read-all", token=token)
    assert status == 200, f"read-all failed: {status} ({body})"

    unread, notifications = _unread_notifications(token)
    assert unread == 0
    assert all(n["is_read"] for n in notifications)

    with db.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM notifications WHERE user_id = %s AND is_read = FALSE",
            (student["id"],),
        )
        assert cur.fetchone()[0] == 0
