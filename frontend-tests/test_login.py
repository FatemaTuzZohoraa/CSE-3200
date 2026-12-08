"""Login, wrong password, admin redirect, and admin-route protection tests."""

from urllib.parse import urlparse

from selenium.webdriver.support.ui import WebDriverWait

from helpers import (
    DEFAULT_TIMEOUT,
    click,
    exists,
    goto,
    login_via_api,
    type_into,
    wait_testid,
)


def _submit_login(driver, email, password):
    goto(driver, "/login")
    type_into(driver, "login-email", email)
    type_into(driver, "login-password", password)
    click(driver, "login-submit")


def test_wrong_password_shows_error(driver, make_student):
    student = make_student()

    _submit_login(driver, student["email"], "definitely-the-wrong-password")

    error = wait_testid(driver, "login-error")
    assert "invalid email or password" in error.text.lower(), f"unexpected error: {error.text!r}"


def test_admin_login_redirects_to_admin_area(driver, admin):
    _submit_login(driver, admin["email"], admin["password"])

    # Either the admin area loads, or an error message explains why not.
    WebDriverWait(driver, DEFAULT_TIMEOUT).until(
        lambda d: "/admin/review" in d.current_url or exists(d, "login-error")
    )

    if exists(driver, "login-error"):
        message = driver.find_element("css selector", '[data-testid="login-error"]').text
        pytest.fail(f"admin login failed: {message!r}")

    wait_testid(driver, "admin-review-page")
    assert urlparse(driver.current_url).path == "/admin/review"


def test_student_cannot_see_admin_dashboard(driver, make_student):
    student = make_student()
    login_via_api(driver, student["email"], student["password"])

    goto(driver, "/admin/review")

    # AdminRoute must bounce a student back to the home page.
    WebDriverWait(driver, DEFAULT_TIMEOUT).until(
        lambda d: urlparse(d.current_url).path == "/"
    )

    assert urlparse(driver.current_url).path == "/"
    assert not exists(driver, "admin-review-page"), "student was able to render the admin dashboard"
