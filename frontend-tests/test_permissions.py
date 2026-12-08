"""API-level authorization checks.

These tests never touch the browser. They confirm the backend enforces the same
rules the UI only hides: admin-only routes reject students, president-only routes
reject ordinary students, and a president of one club cannot manage another
club's data (cross-club denial).
"""

from helpers import api_request, make_user_token


def _tok(user):
    return make_user_token(user["id"])


# ---------------------------------------------------------------------------
# Admin-only routes
# ---------------------------------------------------------------------------
def test_admin_routes_require_login():
    for path in ("/api/admin/clubs", "/api/admin/users", "/api/admin/clubs/all"):
        status, body = api_request("GET", path)
        assert status == 401, f"{path}: expected 401, got {status} ({body})"


def test_student_blocked_from_admin_routes(make_student):
    student = make_student()
    token = _tok(student)

    for path in ("/api/admin/clubs", "/api/admin/users", "/api/admin/clubs/all"):
        status, body = api_request("GET", path, token=token)
        assert status == 403, f"{path}: expected 403 for student, got {status} ({body})"


def test_admin_can_reach_admin_routes(make_student):
    admin = make_student(role="admin")
    status, body = api_request("GET", "/api/admin/clubs", token=_tok(admin))
    assert status == 200, f"admin should reach /api/admin/clubs, got {status} ({body})"


# ---------------------------------------------------------------------------
# President-only routes
# ---------------------------------------------------------------------------
def test_student_blocked_from_president_application_queue(
    make_student, make_club, make_president
):
    club = make_club(status="approved")
    make_president(club["id"])  # a different, real president exists
    other = make_student()

    status, body = api_request(
        "GET", f"/api/clubs/{club['id']}/applications", token=_tok(other)
    )
    assert status == 403, f"expected 403 for non-president, got {status} ({body})"


def test_cross_club_president_cannot_approve_application(
    make_student, make_club, make_president, make_application
):
    club_a = make_club(status="approved")
    club_b = make_club(status="approved")
    make_president(club_a["id"])            # president of A
    president_b = make_president(club_b["id"])  # president of B

    applicant = make_student()
    app = make_application(club_a["id"], applicant["id"], status="pending")

    # President B tries to approve an application that belongs to club A.
    status, body = api_request(
        "POST",
        f"/api/clubs/{club_a['id']}/applications/{app['id']}/approve",
        token=_tok(president_b),
        json={"payment_verified": True},
    )
    assert status == 403, f"expected cross-club 403, got {status} ({body})"


def test_non_host_president_cannot_cancel_event(
    make_club, make_president, make_event
):
    host_club = make_club(status="approved")
    other_club = make_club(status="approved")
    make_president(host_club["id"])
    outsider = make_president(other_club["id"])

    event = make_event(club_id=host_club["id"])

    status, body = api_request(
        "POST", f"/api/events/{event['id']}/cancel", token=_tok(outsider), json={}
    )
    assert status == 403, f"expected 403 for non-host president, got {status} ({body})"


def test_non_host_president_cannot_approve_event_payment(
    make_student, make_club, make_president, make_event, make_registration
):
    host_club = make_club(status="approved")
    other_club = make_club(status="approved")
    make_president(host_club["id"])
    outsider = make_president(other_club["id"])

    event = make_event(club_id=host_club["id"], fee=100)
    student = make_student()
    reg = make_registration(
        event["id"],
        student["id"],
        status="pending_payment",
        payment_method="bkash",
        transaction_id="ZZTESTTRX1",
        amount=100,
    )

    status, body = api_request(
        "POST",
        f"/api/events/{event['id']}/registrations/{reg['id']}/approve-payment",
        token=_tok(outsider),
        json={"payment_verified": True},
    )
    assert status == 403, f"expected 403 for non-host president, got {status} ({body})"


def test_non_president_cannot_add_achievement(make_student, make_club):
    club = make_club(status="approved")
    student = make_student()

    status, body = api_request(
        "POST",
        "/api/achievements",
        token=_tok(student),
        json={
            "club_id": club["id"],
            "title": "ZZTEST Unauthorized",
            "competition": "ZZTEST Competition",
            "rank_label": "1st",
            "description": "ZZTEST description",
            "achieved_on": "2025-01-01",
            "level": "national",
        },
    )
    assert status == 403, f"expected 403 for non-president, got {status} ({body})"


# ---------------------------------------------------------------------------
# Authenticated-but-wrong-target resource checks
# ---------------------------------------------------------------------------
def test_achievement_from_other_club_cannot_be_deleted(
    make_club, make_president, make_achievement
):
    club_a = make_club(status="approved")
    club_b = make_club(status="approved")
    make_president(club_a["id"])
    president_b = make_president(club_b["id"])

    # president A creates (via DB) an achievement for club A
    ach = make_achievement(club_a["id"], created_by=president_b["id"])

    status, body = api_request(
        "DELETE", f"/api/achievements/{ach['id']}", token=_tok(president_b)
    )
    assert status == 403, (
        f"president of another club must not delete this achievement, got {status} ({body})"
    )
