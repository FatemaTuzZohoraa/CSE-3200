"""Event registration tests (UI + database verification)."""

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from helpers import DEFAULT_TIMEOUT, click, exists, goto, login_via_api, wait_testid


def _login(driver, student):
    login_via_api(driver, student["email"], student["password"])


def test_student_can_register_for_event(driver, db, make_student, make_club, make_event):
    student = make_student()
    club = make_club(status="approved")
    event = make_event(club_id=club["id"], fee=0, capacity=10)

    _login(driver, student)
    goto(driver, "/events")

    click(driver, f"event-card-action-{event['id']}")
    wait_testid(driver, "event-register-modal")

    click(driver, "event-register-submit")

    notice = wait_testid(driver, "event-register-notice")
    assert "register" in notice.text.lower(), f"unexpected notice: {notice.text!r}"

    # The UI also flips to the "registered" state.
    wait_testid(driver, "event-registered-state")

    # ...and the row really exists in PostgreSQL.
    with db.cursor() as cur:
        cur.execute(
            "SELECT status FROM event_registrations WHERE event_id = %s AND user_id = %s",
            (event["id"], student["id"]),
        )
        row = cur.fetchone()

    assert row is not None, "no event_registrations row was created"
    assert row[0] == "registered", f"expected status 'registered', got {row[0]!r}"


def test_full_event_blocks_registration(driver, db, make_student, make_club, make_event):
    student = make_student()
    club = make_club(status="approved")
    # capacity = 0 is the project's "event is full" state.
    event = make_event(club_id=club["id"], fee=0, capacity=0)

    _login(driver, student)
    goto(driver, "/events")

    click(driver, f"event-card-action-{event['id']}")
    wait_testid(driver, "event-register-modal")

    blocked = wait_testid(driver, "event-register-blocked")
    assert "full" in blocked.text.lower(), f"unexpected blocked reason: {blocked.text!r}"

    # There must be no way to submit a registration.
    assert not exists(driver, "event-register-submit")

    with db.cursor() as cur:
        cur.execute(
            "SELECT id FROM event_registrations WHERE event_id = %s AND user_id = %s",
            (event["id"], student["id"]),
        )
        assert cur.fetchone() is None, "a registration was created for a full event"

def test_cancel_event_dialog_cancel_keeps_event(driver, db, make_club, make_president, make_event):
    club = make_club(status="approved")
    president = make_president(club["id"])
    event = make_event(club_id=club["id"], title="ZZTEST Cancel Dialog Event")

    login_via_api(driver, president["email"], president["password"])
    goto(driver, "/manage-events")

    wait_testid(driver, f"managed-event-{event['id']}")
    click(driver, f"managed-event-cancel-{event['id']}")

    # In-app confirmation dialog appears (replaces native confirm).
    wait_testid(driver, "confirm-dialog")
    title = driver.find_element(By.CSS_SELECTOR, '[data-testid="confirm-dialog-title"]').text
    assert "cancel event" in title.lower()

    # Cancelling the dialog must do nothing.
    click(driver, "confirm-dialog-cancel")
    WebDriverWait(driver, DEFAULT_TIMEOUT).until(
        EC.invisibility_of_element_located((By.CSS_SELECTOR, '[data-testid="confirm-dialog"]'))
    )

    assert exists(driver, f"managed-event-{event['id']}")
    assert exists(driver, f"managed-event-cancel-{event['id']}")
    assert not exists(driver, f"managed-event-cancelled-note-{event['id']}")

    with db.cursor() as cur:
        cur.execute("SELECT status, cancellation_reason FROM events WHERE id = %s", (event["id"],))
        row = cur.fetchone()

    assert row is not None
    assert row[0] == "published", f"event status changed unexpectedly: {row[0]!r}"
    assert row[1] is None
