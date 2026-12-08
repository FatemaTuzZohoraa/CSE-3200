"""Signup + email-verification gate tests.

Registration only allows @student.ruet.ac.bd addresses.
The backend currently inserts new accounts with is_verified = TRUE,
so signup automatically verifies the account.

The login verification requirement is tested separately using an
unverified account created directly in the database.
"""

import uuid
from urllib.parse import urlparse

from selenium.webdriver.support.ui import WebDriverWait

from helpers import DEFAULT_TIMEOUT, click, goto, type_into, wait_testid


def test_signup_rejects_non_ruet_email(driver):
    goto(driver, "/signup")
    type_into(driver, "signup-name", "ZZTEST Rejected Student")
    type_into(driver, "signup-email", "not.a.ruet.student@example.com")
    type_into(driver, "signup-password", "Passw0rd!")
    type_into(driver, "signup-confirm-password", "Passw0rd!")

    click(driver, "signup-submit")

    error = wait_testid(driver, "signup-error")
    message = error.text.lower()
    assert "student.ruet.ac.bd" in message, (
        f"unexpected error text: {error.text!r}"
    )


def test_signup_succeeds(driver, db, cleanup):
    suffix = uuid.uuid4().hex[:8]
    email = f"zztest.signup.{suffix}@student.ruet.ac.bd"

    goto(driver, "/signup")
    type_into(driver, "signup-name", f"ZZTEST Signup {suffix}")
    type_into(driver, "signup-email", email)
    type_into(driver, "signup-password", "Passw0rd!")
    type_into(driver, "signup-confirm-password", "Passw0rd!")

    click(driver, "signup-submit")

    success = wait_testid(driver, "signup-success")
    assert success.text.strip(), "expected a non-empty success message"

    with db.cursor() as cur:
        cur.execute("SELECT id, is_verified FROM users WHERE email = %s", (email,))
        row = cur.fetchone()

    assert row is not None, "signup did not create a user row"
    cleanup.user(row[0])

    # Signup currently auto-verifies newly created accounts.
    assert row[1] is True, (
        "Backend behaviour changed: signup no longer auto-verifies. "
        "Re-check the verification expectation in the suite."
    )


def test_login_blocked_until_verified_then_allowed(driver, db, make_student):
    student = make_student(verified=False)

    goto(driver, "/login")
    type_into(driver, "login-email", student["email"])
    type_into(driver, "login-password", student["password"])
    click(driver, "login-submit")

    error = wait_testid(driver, "login-error")
    assert "not verified" in error.text.lower(), (
        f"unexpected error: {error.text!r}"
    )

    # Mark the account verified directly (simulates clicking the email link).
    with db.cursor() as cur:
        cur.execute(
            "UPDATE users SET is_verified = TRUE WHERE id = %s",
            (student["id"],)
        )

    goto(driver, "/login")
    type_into(driver, "login-email", student["email"])
    type_into(driver, "login-password", student["password"])
    click(driver, "login-submit")

    WebDriverWait(driver, DEFAULT_TIMEOUT).until(
        lambda d: urlparse(d.current_url).path == "/"
    )
    assert urlparse(driver.current_url).path == "/"