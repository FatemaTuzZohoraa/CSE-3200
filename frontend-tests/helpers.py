"""Shared configuration + small Selenium helpers for the RUET Club Hub E2E suite.

Everything that points at a running service is environment-configurable:

    BASE_URL   frontend Vite URL            (default http://localhost:3000)
    API_URL    Express backend URL          (default http://localhost:5055)
    TOKEN_KEY  localStorage key for the JWT (matches frontend/src/lib/api.js)
    USER_KEY   localStorage key for the user (matches AuthContext.jsx)
    DATABASE_URL / TEST_DATABASE_URL        Postgres connection string
"""

import base64
import hashlib
import hmac
import json
import os
import time
from pathlib import Path

import requests
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

# ---- directory layout -------------------------------------------------------
TESTS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = TESTS_DIR.parent
ARTIFACTS_DIR = TESTS_DIR / "artifacts"

# ---- service URLs (env-overridable) ----------------------------------------
BASE_URL = os.getenv("BASE_URL", "http://localhost:3000").rstrip("/")
API_URL = os.getenv("API_URL", "http://localhost:5055").rstrip("/")

# ---- localStorage keys, copied from frontend/src/lib/api.js + AuthContext ---
TOKEN_KEY = os.getenv("TOKEN_KEY", "clubhub_token")
USER_KEY = os.getenv("USER_KEY", "clubhub_user")

# ---- optional admin credentials (tests skip when missing) -------------------
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD")

# ---- defaults ---------------------------------------------------------------
DEFAULT_TIMEOUT = float(os.getenv("SELENIUM_TIMEOUT", "20"))
DEFAULT_PASSWORD = os.getenv("TEST_STUDENT_PASSWORD", "Passw0rd!")


def get_database_url() -> str:
    """Return the Postgres DSN the backend is actually using.

    Priority: TEST_DATABASE_URL -> DATABASE_URL -> backend/.env -> local default.
    Reading backend/.env keeps the tests pointed at exactly the same database as
    the running API (the repo's .env currently uses a Neon connection string).
    """
    explicit = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    if explicit:
        return explicit

    env_file = PROJECT_ROOT / "backend" / ".env"
    if env_file.exists():
        for raw in env_file.read_text().splitlines():
            line = raw.strip()
            if line.startswith("DATABASE_URL="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")

    return "postgresql://postgres:postgres@localhost:5432/club_hub"


# ---- selector helpers -------------------------------------------------------
def by_testid(value: str):
    return (By.CSS_SELECTOR, f'[data-testid="{value}"]')


def find(driver, testid: str, timeout: float = DEFAULT_TIMEOUT):
    return WebDriverWait(driver, timeout).until(
        EC.presence_of_element_located(by_testid(testid))
    )


def wait_testid(driver, testid: str, timeout: float = DEFAULT_TIMEOUT):
    """Wait for an element with the given data-testid to be present in the DOM."""
    return find(driver, testid, timeout)


def find_visible(driver, testid: str, timeout: float = DEFAULT_TIMEOUT):
    return WebDriverWait(driver, timeout).until(
        EC.visibility_of_element_located(by_testid(testid))
    )


def click(driver, testid: str, timeout: float = DEFAULT_TIMEOUT):
    element = WebDriverWait(driver, timeout).until(
        EC.element_to_be_clickable(by_testid(testid))
    )
    driver.execute_script("arguments[0].scrollIntoView({block: 'center'});", element)
    element.click()
    return element


def type_into(driver, testid: str, text: str, timeout: float = DEFAULT_TIMEOUT):
    element = WebDriverWait(driver, timeout).until(
        EC.visibility_of_element_located(by_testid(testid))
    )
    element.clear()
    element.send_keys(text)
    return element


def exists(driver, testid: str) -> bool:
    return len(driver.find_elements(*by_testid(testid))) > 0


def wait_until(predicate, timeout: float = 8.0, interval: float = 0.15):
    """Poll a zero-argument predicate until it returns a truthy value.

    Useful for backend side effects that are written by fire-and-forget helpers
    (e.g. notification inserts) and therefore may land a moment after the HTTP
    response arrives. Returns the predicate's truthy value or raises TimeoutError.
    """
    deadline = time.time() + timeout
    while time.time() < deadline:
        value = predicate()
        if value:
            return value
        time.sleep(interval)
    raise TimeoutError("condition was not met before the timeout")


def _xpath_literal(value: str) -> str:
    if '"' not in value:
        return f'"{value}"'
    if "'" not in value:
        return f"'{value}'"
    parts = value.split('"')
    return "concat(" + ', \'"\', '.join(f'"{part}"' for part in parts) + ")"


def wait_text(driver, text: str, timeout: float = DEFAULT_TIMEOUT):
    """Wait until the given text appears anywhere in the rendered page."""
    xpath = f"//*[contains(normalize-space(string(.)), {_xpath_literal(text)})]"
    return WebDriverWait(driver, timeout).until(
        EC.presence_of_element_located((By.XPATH, xpath))
    )


# ---- navigation / auth helpers ---------------------------------------------
def goto(driver, path: str = ""):
    if path and not path.startswith("/"):
        path = "/" + path
    driver.get(f"{BASE_URL}{path}")


def set_local_storage(driver, items: dict):
    for key, value in items.items():
        driver.execute_script(
            "window.localStorage.setItem(arguments[0], arguments[1]);", key, value
        )


def login_via_api(driver, email: str, password: str):
    """Log in through the real API, then place the JWT + user in localStorage.

    The frontend reads the token from TOKEN_KEY and re-checks /api/auth/me on
    load, so seeding both keys gives the browser a fully logged-in session.
    """
    response = requests.post(
        f"{API_URL}/api/auth/login",
        json={"email": email, "password": password},
        timeout=20,
    )
    if response.status_code != 200:
        raise AssertionError(
            f"API login failed for {email} ({response.status_code}): {response.text}"
        )

    data = response.json()
    token = data["token"]
    user = data["user"]

    # localStorage is origin-scoped, so make sure the browser is on the app.
    if not driver.current_url.startswith(BASE_URL):
        goto(driver, "/login")

    set_local_storage(driver, {TOKEN_KEY: token, USER_KEY: json.dumps(user)})
    return data


def api_login(email: str, password: str):
    """Pure API login, returns (status, parsed JSON body)."""
    response = requests.post(
        f"{API_URL}/api/auth/login",
        json={"email": email, "password": password},
        timeout=20,
    )
    return response.status_code, (response.json() if response.content else {})


def get_jwt_secret() -> str:
    """Read JWT_SECRET the same way the backend does (backend/.env)."""
    explicit = os.getenv("JWT_SECRET")
    if explicit:
        return explicit
    env_file = PROJECT_ROOT / "backend" / ".env"
    if env_file.exists():
        for raw in env_file.read_text().splitlines():
            line = raw.strip()
            if line.startswith("JWT_SECRET="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return "fallback_ruet_jwt_secret"


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def make_user_token(user_id: int, *, expires_in: int = 3600) -> str:
    """Mint an HS256 JWT for a seeded user.

    The auth middleware only trusts `id` from the token and re-reads the role
    from the database, so a minimal payload is enough. Minting tokens directly
    avoids burning the /api/auth rate limit during test setup.
    """
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {"id": int(user_id), "exp": int(time.time()) + expires_in}
    signing_input = (
        f"{_b64url(json.dumps(header, separators=(',', ':')).encode())}."
        f"{_b64url(json.dumps(payload, separators=(',', ':')).encode())}"
    ).encode("ascii")
    signature = hmac.new(get_jwt_secret().encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{signing_input.decode('ascii')}.{_b64url(signature)}"


def api_request(method: str, path: str, *, token: str | None = None, **kwargs):
    """Call the backend API. Returns (status_code, json_body)."""
    headers = kwargs.pop("headers", {}) or {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    response = requests.request(
        method,
        f"{API_URL}{path}",
        headers=headers,
        timeout=30,
        **kwargs,
    )
    try:
        body = response.json()
    except ValueError:
        body = {}
    return response.status_code, body
