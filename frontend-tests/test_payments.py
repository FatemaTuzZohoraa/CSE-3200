"""Paid-event registration: bKash claim, president verification, rejection."""

import uuid

from helpers import (
    api_request,
    goto,
    login_via_api,
    make_user_token,
    wait_testid,
    wait_until,
)


def _tok(user):
    return make_user_token(user["id"])


def _trx():
    return "ZZTEST" + uuid.uuid4().hex[:10].upper()


def _paid_setup(make_club, make_president, make_event, make_student):
    club = make_club(status="approved", bkash_number="01700000000")
    president = make_president(club["id"])
    event = make_event(club_id=club["id"], fee=100)
    student = make_student()
    return club, president, event, student


def _register(event, student, trx):
    status, body = api_request(
        "POST",
        f"/api/events/{event['id']}/register",
        token=_tok(student),
        json={"payment_method": "bkash", "transaction_id": trx},
    )
    assert status == 201, f"register failed: {status} ({body})"
    return int(body["registration"]["id"])


def _registration(db, reg_id):
    with db.cursor() as cur:
        cur.execute("SELECT status FROM event_registrations WHERE id = %s", (reg_id,))
        return cur.fetchone()[0]


def _latest_payment(db, reg_id):
    with db.cursor() as cur:
        cur.execute(
            "SELECT status, transaction_id, review_note, amount::float8 "
            "FROM payments WHERE registration_id = %s ORDER BY id DESC LIMIT 1",
            (reg_id,),
        )
        return cur.fetchone()


def test_register_without_transaction_id_is_rejected(
    db, make_club, make_president, make_event, make_student
):
    _, _, event, student = _paid_setup(
        make_club, make_president, make_event, make_student
    )

    status, body = api_request(
        "POST",
        f"/api/events/{event['id']}/register",
        token=_tok(student),
        json={"payment_method": "bkash"},
    )
    assert status == 400, f"expected 400, got {status} ({body})"
    assert "transaction" in body["message"].lower()

    with db.cursor() as cur:
        cur.execute(
            "SELECT id FROM event_registrations WHERE event_id = %s AND user_id = %s",
            (event["id"], student["id"]),
        )
        assert cur.fetchone() is None


def test_register_then_president_approves(
    db, make_club, make_president, make_event, make_student
):
    _, president, event, student = _paid_setup(
        make_club, make_president, make_event, make_student
    )
    trx = _trx()
    reg_id = _register(event, student, trx)

    assert _registration(db, reg_id) == "pending_payment"
    payment = _latest_payment(db, reg_id)
    assert payment[0] == "pending"
    assert payment[1] == trx
    assert payment[3] == 100.0

    status, body = api_request(
        "POST",
        f"/api/events/{event['id']}/registrations/{reg_id}/approve-payment",
        token=_tok(president),
        json={"payment_verified": True},
    )
    assert status == 200, f"approve failed: {status} ({body})"

    assert _registration(db, reg_id) == "registered"
    assert _latest_payment(db, reg_id)[0] == "success"

    def _notified():
        with db.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) FROM notifications WHERE user_id = %s "
                "AND title = 'Payment confirmed'",
                (student["id"],),
            )
            return cur.fetchone()[0] > 0

    wait_until(_notified)


def test_reject_payment_then_student_resubmits(
    db, make_club, make_president, make_event, make_student
):
    _, president, event, student = _paid_setup(
        make_club, make_president, make_event, make_student
    )
    reg_id = _register(event, student, _trx())

    status, body = api_request(
        "POST",
        f"/api/events/{event['id']}/registrations/{reg_id}/reject-payment",
        token=_tok(president),
        json={"comment": "ZZTEST transaction not found"},
    )
    assert status == 200, f"reject failed: {status} ({body})"
    assert _registration(db, reg_id) == "pending_payment"
    rejected = _latest_payment(db, reg_id)
    assert rejected[0] == "failed"
    assert rejected[2] == "ZZTEST transaction not found"

    new_trx = _trx()
    status, body = api_request(
        "POST",
        f"/api/events/{event['id']}/payment",
        token=_tok(student),
        json={"payment_method": "bkash", "transaction_id": new_trx},
    )
    assert status == 201, f"resubmit failed: {status} ({body})"

    latest = _latest_payment(db, reg_id)
    assert latest[0] == "pending"
    assert latest[1] == new_trx
    with db.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM payments WHERE registration_id = %s", (reg_id,)
        )
        assert cur.fetchone()[0] == 2


def test_ui_student_sees_pending_payment_state(
    driver, make_club, make_president, make_event, make_student
):
    _, _, event, student = _paid_setup(
        make_club, make_president, make_event, make_student
    )
    reg_id = _register(event, student, _trx())

    login_via_api(driver, student["email"], student["password"])
    goto(driver, "/my-event-registrations")
    wait_testid(driver, "my-event-registrations-page")
    row = wait_testid(driver, f"my-reg-{reg_id}")
    assert "waiting for payment check" in row.text.lower()
