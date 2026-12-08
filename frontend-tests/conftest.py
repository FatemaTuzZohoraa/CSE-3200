"""pytest fixtures for the RUET Club Hub Selenium suite.

Design rules (see task brief):
  * never DROP/TRUNCATE/reset tables and never touch seed.sql data;
  * every factory inserts its own rows and the `cleanup` fixture deletes exactly
    those rows again after the test, in a foreign-key-safe order;
  * the database DSN comes from the same place the backend reads it from.
"""

import os
import sys
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import psycopg2
import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

sys.path.insert(0, os.path.dirname(__file__))

from helpers import (  # noqa: E402
    ARTIFACTS_DIR,
    DEFAULT_PASSWORD,
    get_database_url,
)


# ---------------------------------------------------------------------------
# Screenshot-on-failure plumbing
# ---------------------------------------------------------------------------
@pytest.hookimpl(hookwrapper=True, tryfirst=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    setattr(item, f"rep_{report.when}", report)


# ---------------------------------------------------------------------------
# Browser fixture
# ---------------------------------------------------------------------------
def _browser_binary():
    override = os.getenv("BROWSER_BINARY")
    if override:
        return override

    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    return None


@pytest.fixture
def driver(request):
    options = Options()

    binary = _browser_binary()
    if binary:
        options.binary_location = binary

    headless = os.getenv("HEADLESS", "1") != "0"
    if headless:
        options.add_argument("--headless=new")

    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.add_argument("--disable-popup-blocking")
    options.add_argument("--window-size=1440,1000")

    browser = webdriver.Chrome(options=options)
    browser.set_page_load_timeout(90)

    yield browser

    # On failure, keep a screenshot in artifacts/ for debugging.
    report = getattr(request.node, "rep_call", None)
    if report is not None and report.failed:
        ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
        safe_name = "".join(c if c.isalnum() or c in "-_." else "_" for c in request.node.name)
        try:
            browser.save_screenshot(str(ARTIFACTS_DIR / f"{safe_name}.png"))
        except Exception as exc:  # pragma: no cover - best effort only
            print(f"[screenshot] could not save screenshot: {exc}")

    browser.quit()


# ---------------------------------------------------------------------------
# Database + cleanup
# ---------------------------------------------------------------------------
@pytest.fixture
def db():
    connection = psycopg2.connect(get_database_url(), connect_timeout=15)
    connection.autocommit = True
    try:
        yield connection
    finally:
        connection.close()


class Cleanup:
    """Collects ids created by the factories and removes them after the test."""

    def __init__(self):
        self.users = set()
        self.clubs = set()
        self.events = set()
        self.emails = set()

    def user(self, user_id):
        self.users.add(int(user_id))

    def club(self, club_id):
        self.clubs.add(int(club_id))

    def event(self, event_id):
        self.events.add(int(event_id))

    def email(self, email):
        self.emails.add(email.lower())

    def run(self, connection):
        warnings = []

        def safe(cur, sql, params=None):
            try:
                cur.execute(sql, params)
            except psycopg2.Error as exc:  # keep going; report at the end
                warnings.append(f"{exc.__class__.__name__}: {exc} :: {sql.splitlines()[0]}")

        with connection.cursor() as cur:
            event_ids = list(self.events)
            if event_ids:
                safe(cur, "DELETE FROM payments WHERE registration_id IN "
                          "(SELECT id FROM event_registrations WHERE event_id = ANY(%s))", (event_ids,))
                safe(cur, "DELETE FROM event_registrations WHERE event_id = ANY(%s)", (event_ids,))
                safe(cur, "DELETE FROM event_clubs WHERE event_id = ANY(%s)", (event_ids,))
                safe(cur, "DELETE FROM events WHERE id = ANY(%s)", (event_ids,))

            club_ids = list(self.clubs)
            if club_ids:
                safe(cur, "DELETE FROM notifications WHERE announcement_id IN "
                          "(SELECT id FROM announcements WHERE club_id = ANY(%s))", (club_ids,))
                safe(cur, "DELETE FROM payments WHERE membership_application_id IN "
                          "(SELECT id FROM membership_applications WHERE club_id = ANY(%s))", (club_ids,))
                safe(cur, "DELETE FROM membership_applications WHERE club_id = ANY(%s)", (club_ids,))
                safe(cur, "DELETE FROM achievements WHERE club_id = ANY(%s)", (club_ids,))
                safe(cur, "DELETE FROM announcements WHERE club_id = ANY(%s)", (club_ids,))
                safe(cur, "DELETE FROM club_leaderships WHERE club_id = ANY(%s)", (club_ids,))
                safe(cur, "DELETE FROM club_members WHERE club_id = ANY(%s)", (club_ids,))
                safe(cur, "DELETE FROM club_status_history WHERE club_id = ANY(%s)", (club_ids,))
                safe(cur, "DELETE FROM club_deletion_requests WHERE club_id = ANY(%s)", (club_ids,))
                safe(cur, "DELETE FROM president_handover_requests WHERE club_id = ANY(%s)", (club_ids,))

                # Any event organised by a test club must go before the club row.
                cur.execute(
                    "SELECT DISTINCT event_id FROM event_clubs WHERE club_id = ANY(%s)",
                    (club_ids,),
                )
                club_event_ids = [row[0] for row in cur.fetchall()]
                if club_event_ids:
                    safe(cur, "DELETE FROM payments WHERE registration_id IN "
                              "(SELECT id FROM event_registrations WHERE event_id = ANY(%s))",
                         (club_event_ids,))
                    safe(cur, "DELETE FROM event_registrations WHERE event_id = ANY(%s)", (club_event_ids,))
                    safe(cur, "DELETE FROM event_clubs WHERE event_id = ANY(%s)", (club_event_ids,))
                    safe(cur, "DELETE FROM events WHERE id = ANY(%s)", (club_event_ids,))
                safe(cur, "DELETE FROM event_clubs WHERE club_id = ANY(%s)", (club_ids,))

                safe(cur, "DELETE FROM clubs WHERE id = ANY(%s)", (club_ids,))

            user_ids = set(self.users)
            if self.emails:
                cur.execute("SELECT id FROM users WHERE email = ANY(%s)", (list(self.emails),))
                user_ids.update(row[0] for row in cur.fetchall())

            if user_ids:
                uids = list(user_ids)
                safe(cur, "DELETE FROM payments WHERE registration_id IN "
                          "(SELECT id FROM event_registrations WHERE user_id = ANY(%s))", (uids,))
                safe(cur, "DELETE FROM event_registrations WHERE user_id = ANY(%s)", (uids,))
                safe(cur, "DELETE FROM notifications WHERE user_id = ANY(%s)", (uids,))
                safe(cur, "DELETE FROM membership_applications WHERE user_id = ANY(%s)", (uids,))
                safe(cur, "DELETE FROM achievements WHERE created_by = ANY(%s) OR user_id = ANY(%s)",
                     (uids, uids))
                safe(cur, "DELETE FROM announcements WHERE created_by = ANY(%s)", (uids,))
                safe(cur, "DELETE FROM club_status_history WHERE acted_by = ANY(%s)", (uids,))
                safe(cur, "DELETE FROM club_deletion_requests WHERE requested_by = ANY(%s) "
                          "OR reviewed_by = ANY(%s)", (uids, uids))
                safe(cur, "DELETE FROM president_handover_requests WHERE requested_by = ANY(%s) "
                          "OR proposed_president_id = ANY(%s) OR reviewed_by = ANY(%s)",
                     (uids, uids, uids))
                safe(cur, "DELETE FROM club_leaderships WHERE user_id = ANY(%s)", (uids,))
                safe(cur, "DELETE FROM club_members WHERE user_id = ANY(%s)", (uids,))

                cur.execute("SELECT id FROM events WHERE created_by = ANY(%s)", (uids,))
                extra_events = [row[0] for row in cur.fetchall()]
                if extra_events:
                    safe(cur, "DELETE FROM payments WHERE registration_id IN "
                              "(SELECT id FROM event_registrations WHERE event_id = ANY(%s))", (extra_events,))
                    safe(cur, "DELETE FROM event_registrations WHERE event_id = ANY(%s)", (extra_events,))
                    safe(cur, "DELETE FROM event_clubs WHERE event_id = ANY(%s)", (extra_events,))
                    safe(cur, "DELETE FROM events WHERE id = ANY(%s)", (extra_events,))

                safe(cur, "DELETE FROM users WHERE id = ANY(%s)", (uids,))

        if warnings:
            print("\n[cleanup] some rows could not be removed:")
            for warning in warnings:
                print(f"  - {warning}")


@pytest.fixture
def cleanup(db):
    collector = Cleanup()
    yield collector
    collector.run(db)


# ---------------------------------------------------------------------------
# Data factories (insert directly into the real schema)
# ---------------------------------------------------------------------------
def _hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


@pytest.fixture
def make_student(db, cleanup):
    def _make(*, name=None, email=None, password=DEFAULT_PASSWORD, role="student", verified=True):
        suffix = uuid.uuid4().hex[:10]
        name = name or f"ZZTEST Student {suffix}"
        email = (email or f"zztest.{suffix}@student.ruet.ac.bd").lower()

        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO users (name, email, password_hash, is_verified, role)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id
                """,
                (name, email, _hash_password(password), verified, role),
            )
            user_id = cur.fetchone()[0]

        cleanup.user(user_id)
        return {
            "id": user_id,
            "name": name,
            "email": email,
            "password": password,
            "role": role,
            "verified": verified,
        }

    return _make


@pytest.fixture
def admin(make_student):
    """A verified admin account (no env vars needed)."""
    return make_student(role="admin")


@pytest.fixture
def make_club(db, cleanup):
    def _make(
        *,
        name=None,
        status="approved",
        category="Technology",
        description=None,
        advisor_name="Dr. E2E Advisor",
        advisor_email=None,
        bkash_number=None,
        membership_fee=0,
    ):
        suffix = uuid.uuid4().hex[:8]
        name = name or f"ZZTEST Club {suffix}"
        description = description or f"ZZTEST automatically created test club {suffix}."
        advisor_email = advisor_email or f"zztest.advisor.{suffix}@ruet.ac.bd"

        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO clubs
                    (name, description, category, advisor_name, advisor_email,
                     status, bkash_number, membership_fee)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (name, description, category, advisor_name, advisor_email,
                 status, bkash_number, membership_fee),
            )
            club_id = cur.fetchone()[0]

        cleanup.club(club_id)
        return {
            "id": club_id,
            "name": name,
            "status": status,
            "category": category,
        }

    return _make


@pytest.fixture
def make_event(db, cleanup, make_student):
    def _make(
        *,
        club_id,
        created_by=None,
        title=None,
        description="ZZTEST automatically created event.",
        venue="ZZTEST Auditorium",
        capacity=None,
        fee=0,
        status="published",
        audience="all_students",
        start_in_hours=48,
        duration_hours=2,
        deadline_in_hours=24,
        is_primary=True,
    ):
        suffix = uuid.uuid4().hex[:8]
        title = title or f"ZZTEST Event {suffix}"

        if created_by is None:
            created_by = make_student()["id"]

        now = datetime.now(timezone.utc)
        start_at = now + timedelta(hours=start_in_hours)
        end_at = start_at + timedelta(hours=duration_hours)
        deadline = now + timedelta(hours=deadline_in_hours)

        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO events
                    (title, description, venue, start_at, end_at, registration_deadline,
                     capacity, fee, status, created_by, audience)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (title, description, venue, start_at, end_at, deadline,
                 capacity, fee, status, created_by, audience),
            )
            event_id = cur.fetchone()[0]

            cur.execute(
                """
                INSERT INTO event_clubs (event_id, club_id, is_primary)
                VALUES (%s, %s, %s)
                """,
                (event_id, club_id, is_primary),
            )

        cleanup.event(event_id)
        return {
            "id": event_id,
            "title": title,
            "club_id": club_id,
            "capacity": capacity,
            "fee": fee,
            "audience": audience,
            "created_by": created_by,
        }

    return _make


@pytest.fixture
def make_member(db, cleanup):
    """Add a user to a club's member list (no leadership row)."""

    def _make(club_id, user_id, *, member_role="member", position=None):
        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO club_members (club_id, user_id, member_role, position, left_at)
                VALUES (%s, %s, %s, %s, NULL)
                ON CONFLICT (club_id, user_id) DO UPDATE
                    SET member_role = EXCLUDED.member_role,
                        position = EXCLUDED.position,
                        left_at = NULL
                """,
                (club_id, user_id, member_role, position),
            )
        return {"club_id": club_id, "user_id": user_id,
                "member_role": member_role, "position": position}

    return _make


@pytest.fixture
def make_president(db, cleanup, make_student, make_member):
    """Create a student and make them the current president of a club.

    `club_leaderships` has a composite FK to `club_members`, so the member row
    is inserted first. The partial unique index `one_current_president_per_club`
    means the club must not already have an active president.
    """

    def _make(club_id, *, email=None, member_role="president", position=None):
        student = make_student(email=email)
        make_member(club_id, student["id"], member_role=member_role, position=position)
        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO club_leaderships (club_id, user_id, started_at, ended_at)
                VALUES (%s, %s, NOW(), NULL)
                RETURNING id
                """,
                (club_id, student["id"]),
            )
            leadership_id = cur.fetchone()[0]
        student.update({"club_id": club_id, "member_role": member_role,
                        "position": position, "leadership_id": leadership_id})
        return student

    return _make


@pytest.fixture
def make_application(db, cleanup):
    """Create a membership application (optionally with a pending payment)."""

    def _make(
        club_id,
        user_id,
        *,
        status="pending",
        motivation="ZZTEST motivation",
        experience="ZZTEST experience",
        phone="01712345678",
        decided_by=None,
        decision_comment=None,
        payment_method=None,
        transaction_id=None,
        payment_status="pending",
        amount=0,
    ):
        if status in ("approved", "rejected") and decided_by is None:
            raise ValueError("decided_by is required when status is approved/rejected")

        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO membership_applications
                    (club_id, user_id, motivation, experience, status,
                     decided_by, decided_at, decision_comment, phone)
                VALUES (%s, %s, %s, %s, %s, %s,
                        CASE WHEN %s IS NULL THEN NULL ELSE NOW() END, %s, %s)
                RETURNING id
                """,
                (club_id, user_id, motivation, experience, status,
                 decided_by, decided_by, decision_comment, phone),
            )
            application_id = cur.fetchone()[0]

            payment_id = None
            if payment_method:
                cur.execute(
                    """
                    INSERT INTO payments
                        (membership_application_id, amount, method, transaction_id, status)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (application_id, amount, payment_method, transaction_id, payment_status),
                )
                payment_id = cur.fetchone()[0]

        return {
            "id": application_id,
            "club_id": club_id,
            "user_id": user_id,
            "status": status,
            "payment_id": payment_id,
            "payment_method": payment_method,
        }

    return _make


@pytest.fixture
def make_registration(db, cleanup):
    """Create an event registration (optionally with a payment row)."""

    def _make(
        event_id,
        user_id,
        *,
        status="registered",
        attended=False,
        payment_method=None,
        transaction_id=None,
        payment_status="pending",
        amount=0,
    ):
        attended_at = datetime.now(timezone.utc) if attended else None
        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO event_registrations (event_id, user_id, status, attended_at)
                VALUES (%s, %s, %s, %s)
                RETURNING id
                """,
                (event_id, user_id, status, attended_at),
            )
            registration_id = cur.fetchone()[0]

            payment_id = None
            if payment_method:
                cur.execute(
                    """
                    INSERT INTO payments
                        (registration_id, amount, method, transaction_id, status)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (registration_id, amount, payment_method, transaction_id, payment_status),
                )
                payment_id = cur.fetchone()[0]

        return {
            "id": registration_id,
            "event_id": event_id,
            "user_id": user_id,
            "status": status,
            "attended": attended,
            "payment_id": payment_id,
            "payment_method": payment_method,
        }

    return _make


@pytest.fixture
def make_notification(db, cleanup):
    """Create a notification row for a user."""

    def _make(
        user_id,
        *,
        title="ZZTEST notification",
        message="ZZTEST notification body",
        type="general",
        link=None,
        announcement_id=None,
        is_read=False,
    ):
        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO notifications
                    (user_id, announcement_id, type, title, message, link, is_read)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (user_id, announcement_id, type, title, message, link, is_read),
            )
            notification_id = cur.fetchone()[0]
        return {"id": notification_id, "user_id": user_id,
                "title": title, "is_read": is_read}

    return _make


@pytest.fixture
def make_achievement(db, cleanup):
    """Create an achievement row (defaults to the schema's `pending` status)."""

    def _make(
        club_id,
        created_by,
        *,
        title=None,
        competition="ZZTEST Competition",
        rank_label="1st",
        description="ZZTEST achievement description",
        achieved_on=None,
        level="national",
        certificate_url=None,
        status="pending",
        user_id=None,
        proof_url=None,
    ):
        suffix = uuid.uuid4().hex[:8]
        title = title or f"ZZTEST Achievement {suffix}"
        achieved_on = achieved_on or datetime.now(timezone.utc).date()

        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO achievements
                    (club_id, title, competition, rank_label, description,
                     achieved_on, level, certificate_url, created_by,
                     user_id, proof_url, status)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (club_id, title, competition, rank_label, description,
                 achieved_on, level, certificate_url, created_by,
                 user_id, proof_url, status),
            )
            achievement_id = cur.fetchone()[0]
        return {"id": achievement_id, "club_id": club_id, "title": title,
                "status": status, "created_by": created_by}

    return _make


@pytest.fixture
def make_announcement(db, cleanup):
    """Create a club announcement."""

    def _make(club_id, created_by, *, title=None, body="ZZTEST announcement body"):
        suffix = uuid.uuid4().hex[:8]
        title = title or f"ZZTEST Announcement {suffix}"
        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO announcements (title, body, created_by, club_id)
                VALUES (%s, %s, %s, %s)
                RETURNING id
                """,
                (title, body, created_by, club_id),
            )
            announcement_id = cur.fetchone()[0]
        return {"id": announcement_id, "club_id": club_id,
                "title": title, "body": body, "created_by": created_by}

    return _make
