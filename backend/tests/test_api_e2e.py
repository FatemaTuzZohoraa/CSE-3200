"""
Comprehensive end-to-end pytest suite with mock data for RUET Club Zone API.
Tests against the live backend at http://localhost:3001.
"""
import os
import re
import time
import uuid
import hmac
import hashlib
import base64
import json
from datetime import datetime, timedelta, timezone
import pytest
import requests

BASE_URL = os.environ.get("API_BASE_URL", "http://localhost:3001")
RUN_ID = uuid.uuid4().hex[:6].upper()


def _load_jwt_secret() -> str:
    env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            if line.startswith("JWT_SECRET="):
                return line.split("=", 1)[1].strip()
    raise RuntimeError("JWT_SECRET not found in backend/.env")


def _make_admin_jwt() -> str:
    secret = _load_jwt_secret().encode("utf-8")
    header = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).rstrip(b"=")
    now = int(time.time())
    payload_data = {
        "id": 1,
        "email": "dsw@admin.ruet.ac.bd",
        "role": "admin",
        "iat": now,
        "exp": now + 3600,
    }
    payload = base64.urlsafe_b64encode(json.dumps(payload_data).encode()).rstrip(b"=")
    signing_input = header + b"." + payload
    sig = base64.urlsafe_b64encode(hmac.new(secret, signing_input, hashlib.sha256).digest()).rstrip(b"=")
    return (signing_input + b"." + sig).decode("utf-8")


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def state():
    """Shared session state across ordered E2E tests."""
    return {
        "admin_token": _make_admin_jwt(),
        "users": [],
        "club_id": None,
        "free_event_id": None,
        "paid_event_id": None,
        "reg_ids": [],
    }


def test_01_health_and_public_clubs():
    r = requests.get(f"{BASE_URL}/")
    assert r.status_code == 200
    assert r.json()["success"] is True

    clubs = requests.get(f"{BASE_URL}/api/clubs").json()
    assert clubs["success"] is True
    assert len(clubs["clubs"]) >= 8
    # Verify clubs.docx data was imported
    rcs = next((c for c in clubs["clubs"] if c["name"] == "RUET Computing Society"), None)
    assert rcs is not None
    assert rcs["advisor_name"] == "Dr. Md. Shahid Uz Zaman"
    assert rcs["logo_url"] == "/club-photos/ruet-computing-society.jpeg"


def test_02_bulk_signup_gmail_and_edumail(state):
    mock_profiles = [
        {"name": f"Mock Pres {RUN_ID}", "email": f"mock.pres.{RUN_ID.lower()}@gmail.com", "password": "Pass@1234"},
        {"name": f"Mock VP {RUN_ID}", "email": f"mock.vp.{RUN_ID.lower()}@gmail.com", "password": "Pass@1234"},
        {"name": f"Mock Member1 {RUN_ID}", "email": f"2291{int(RUN_ID[:3], 16) % 900 + 100}@student.ruet.ac.bd", "password": "Pass@1234"},
        {"name": f"Mock Member2 {RUN_ID}", "email": f"mock.m2.{RUN_ID.lower()}@gmail.com", "password": "Pass@1234"},
        {"name": f"Mock Member3 {RUN_ID}", "email": f"mock.m3.{RUN_ID.lower()}@gmail.com", "password": "Pass@1234"},
    ]

    for prof in mock_profiles:
        reg = requests.post(f"{BASE_URL}/api/auth/register", json=prof)
        assert reg.status_code == 201, reg.text
        data = reg.json()
        assert data["success"] is True
        assert data["user"]["is_verified"] is True

        # Immediate login without email verification
        login = requests.post(
            f"{BASE_URL}/api/auth/login",
            json={"email": prof["email"], "password": prof["password"]},
        )
        assert login.status_code == 200, login.text
        ldata = login.json()
        assert ldata["token"]
        prof["id"] = ldata["user"]["id"]
        prof["token"] = ldata["token"]
        state["users"].append(prof)

    # Duplicate email rejected
    dup = requests.post(f"{BASE_URL}/api/auth/register", json=mock_profiles[0])
    assert dup.status_code == 409

    # Invalid domain rejected
    bad_domain = requests.post(
        f"{BASE_URL}/api/auth/register",
        json={"name": "Bad", "email": f"bad.{RUN_ID}@yahoo.com", "password": "Pass@1234"},
    )
    assert bad_domain.status_code == 400


def test_03_login_validation_and_profile_update(state):
    u = state["users"][0]

    # Wrong password rejected
    bad_login = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": u["email"], "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Profile update
    new_name = f"Mock Pres Updated {RUN_ID}"
    upd = requests.patch(
        f"{BASE_URL}/api/auth/profile",
        headers=auth_headers(u["token"]),
        json={"name": new_name},
    )
    assert upd.status_code == 200
    assert upd.json()["user"]["name"] == new_name
    u["name"] = new_name

    # Change password & restore
    ch1 = requests.post(
        f"{BASE_URL}/api/auth/change-password",
        headers=auth_headers(u["token"]),
        json={"currentPassword": u["password"], "newPassword": "TempPass@999"},
    )
    assert ch1.status_code == 200
    ch2 = requests.post(
        f"{BASE_URL}/api/auth/change-password",
        headers=auth_headers(u["token"]),
        json={"currentPassword": "TempPass@999", "newPassword": u["password"]},
    )
    assert ch2.status_code == 200


def test_04_forgot_password_real_smtp_and_invalid_otp(state):
    u = state["users"][4]
    fp = requests.post(f"{BASE_URL}/api/auth/forgot-password", json={"email": u["email"]})
    assert fp.status_code == 200, fp.text
    fdata = fp.json()
    assert fdata["success"] is True
    # Should never leak dev_otp directly on screen
    assert "dev_otp" not in fdata
    # Ethereal preview URL returned when Gmail SMTP isn't configured
    if "email_preview_url" in fdata:
        assert fdata["email_preview_url"].startswith("https://ethereal.email/message/")

    # Invalid OTP rejected
    bad_reset = requests.post(
        f"{BASE_URL}/api/auth/reset-password",
        json={"email": u["email"], "otp": "000000", "newPassword": "NewPass@123"},
    )
    assert bad_reset.status_code == 400


def test_05_dsw_name_and_club_submission_approval(state):
    # Verify DSW name is Dr. Md Rabiul Islam Sarker
    me = requests.get(f"{BASE_URL}/api/auth/me", headers=auth_headers(state["admin_token"]))
    assert me.status_code == 200
    assert me.json()["user"]["name"] == "Dr. Md Rabiul Islam Sarker"

    pres = state["users"][0]
    club_payload = {
        "name": f"Mock AI & Robotics Guild {RUN_ID}",
        "description": "A mock student society for testing full-stack club workflows with pytest.",
        "category": "Technology",
        "advisor_name": "Dr. Test Advisor",
        "advisor_email": "advisor@ruet.ac.bd",
        "advisor_department": "CSE",
    }
    create_res = requests.post(
        f"{BASE_URL}/api/clubs",
        headers=auth_headers(pres["token"]),
        json=club_payload,
    )
    assert create_res.status_code == 201, create_res.text
    club_id = create_res.json()["club"]["id"]
    state["club_id"] = club_id

    # DSW approves the club
    approve_res = requests.post(
        f"{BASE_URL}/api/admin/clubs/{club_id}/approve",
        headers=auth_headers(state["admin_token"]),
        json={"comment": "Approved by automated pytest suite."},
    )
    assert approve_res.status_code == 200, approve_res.text

    # Public club detail endpoint works
    detail = requests.get(f"{BASE_URL}/api/clubs/{club_id}")
    assert detail.status_code == 200
    assert detail.json()["club"]["name"] == club_payload["name"]


def test_06_president_edits_club_info_and_advisor(state):
    pres = state["users"][0]
    club_id = state["club_id"]
    patch_res = requests.patch(
        f"{BASE_URL}/api/clubs/{club_id}",
        headers=auth_headers(pres["token"]),
        json={
            "description": f"Updated description for {RUN_ID} with new supervisor.",
            "advisor_name": "Prof. Dr. Updated Supervisor",
            "advisor_email": "supervisor@ruet.ac.bd",
            "advisor_department": "EEE",
        },
    )
    assert patch_res.status_code == 200, patch_res.text
    updated = patch_res.json()["club"]
    assert updated["advisor_name"] == "Prof. Dr. Updated Supervisor"
    assert updated["advisor_department"] == "EEE"


def test_07_membership_applications_and_brief_dashboard(state):
    pres = state["users"][0]
    club_id = state["club_id"]

    # 3 mock students apply to join
    for idx, applicant in enumerate(state["users"][1:4]):
        app_res = requests.post(
            f"{BASE_URL}/api/clubs/{club_id}/applications",
            headers=auth_headers(applicant["token"]),
            json={
                "student_id": f"2203{100 + idx}",
                "department": "CSE",
                "batch": "22",
                "phone": "01711000000",
                "motivation": f"Excited to contribute to mock club {RUN_ID}!",
            },
        )
        assert app_res.status_code == 201, app_res.text

    # President lists applications and approves first two, rejects third
    apps_res = requests.get(
        f"{BASE_URL}/api/clubs/{club_id}/applications",
        headers=auth_headers(pres["token"]),
    )
    assert apps_res.status_code == 200
    apps = apps_res.json()["applications"]
    assert len(apps) == 3

    for a in apps[:2]:
        ok = requests.post(
            f"{BASE_URL}/api/clubs/{club_id}/applications/{a['id']}/approve",
            headers=auth_headers(pres["token"]),
            json={"payment_verified": True},
        )
        assert ok.status_code == 200, ok.text

    rej = requests.post(
        f"{BASE_URL}/api/clubs/{club_id}/applications/{apps[2]['id']}/reject",
        headers=auth_headers(pres["token"]),
        json={"comment": "Capacity full for this batch."},
    )
    assert rej.status_code == 200, rej.text

    # Brief user dashboard endpoints for an approved member
    vp = state["users"][1]
    mem_res = requests.get(f"{BASE_URL}/api/clubs/my-memberships", headers=auth_headers(vp["token"]))
    assert mem_res.status_code == 200
    assert any(str(m["id"]) == str(club_id) for m in mem_res.json()["memberships"])

    ach_res = requests.get(f"{BASE_URL}/api/clubs/my-achievements", headers=auth_headers(vp["token"]))
    assert ach_res.status_code == 200


def test_08_club_dashboard_achievements_and_announcements(state):
    pres = state["users"][0]
    vp = state["users"][1]
    club_id = state["club_id"]

    # President submits an achievement linked to VP
    ach_post = requests.post(
        f"{BASE_URL}/api/clubs/{club_id}/dashboard/achievements",
        headers=auth_headers(pres["token"]),
        json={
            "title": f"Champion at Mock Hackathon {RUN_ID}",
            "description": "Won 1st place in national robotics/AI hackathon.",
            "achieved_on": "2026-11-15",
            "competition": "RUET TechFest",
            "rank_label": "1st Place",
            "level": "national",
            "proof_url": "https://example.com/hackathon-proof.pdf",
            "user_id": vp["id"],
        },
    )
    assert ach_post.status_code == 201, ach_post.text

    # VP's brief dashboard now lists the achievement
    my_ach = requests.get(f"{BASE_URL}/api/clubs/my-achievements", headers=auth_headers(vp["token"])).json()
    assert any(a["title"] == f"Champion at Mock Hackathon {RUN_ID}" for a in my_ach["achievements"])

    # President posts an announcement
    ann = requests.post(
        f"{BASE_URL}/api/clubs/{club_id}/announcements",
        headers=auth_headers(pres["token"]),
        json={"title": f"Welcome Notice {RUN_ID}", "body": "First general meeting this Sunday at 4 PM."},
    )
    assert ann.status_code == 201, ann.text


def test_09_events_and_bkash_cash_payments(state):
    pres = state["users"][0]
    m1 = state["users"][2]
    m2 = state["users"][3]
    club_id = state["club_id"]

    # Set club bKash number
    bk = requests.patch(
        f"{BASE_URL}/api/clubs/{club_id}/membership-settings",
        headers=auth_headers(pres["token"]),
        json={"bkash_number": "01712345678", "membership_fee": 0},
    )
    assert bk.status_code == 200, bk.text

    now = datetime.now(timezone.utc)
    start_at = (now + timedelta(days=5)).isoformat()
    end_at = (now + timedelta(days=5, hours=3)).isoformat()
    deadline = (now + timedelta(days=4)).isoformat()

    # Create free event
    ev_free = requests.post(
        f"{BASE_URL}/api/events",
        headers=auth_headers(pres["token"]),
        json={
            "title": f"Free Orientation {RUN_ID}",
            "description": "Open orientation session for all RUET students.",
            "venue": "RUET Auditorium",
            "start_at": start_at,
            "end_at": end_at,
            "registration_deadline": deadline,
            "capacity": 50,
            "fee": 0,
            "audience": "all_students",
            "club_id": int(club_id),
        },
    )
    assert ev_free.status_code == 201, ev_free.text
    state["free_event_id"] = ev_free.json()["event"]["id"]

    # Create paid event (300 BDT)
    ev_paid = requests.post(
        f"{BASE_URL}/api/events",
        headers=auth_headers(pres["token"]),
        json={
            "title": f"Paid Workshop {RUN_ID}",
            "description": "Hands-on hardware & AI workshop with kit.",
            "venue": "CSE Seminar Room",
            "start_at": start_at,
            "end_at": end_at,
            "registration_deadline": deadline,
            "capacity": 30,
            "fee": 300,
            "audience": "all_students",
            "club_id": int(club_id),
        },
    )
    assert ev_paid.status_code == 201, ev_paid.text
    state["paid_event_id"] = ev_paid.json()["event"]["id"]

    # Student 1 registers for free event -> immediately 'registered'
    r_free = requests.post(
        f"{BASE_URL}/api/events/{state['free_event_id']}/register",
        headers=auth_headers(m1["token"]),
        json={},
    )
    assert r_free.status_code == 201, r_free.text
    assert r_free.json()["registration"]["status"] == "registered"

    # Student 1 registers for paid event via bKash -> 'pending_payment'
    trx = f"TRX{RUN_ID}99"
    r_bkash = requests.post(
        f"{BASE_URL}/api/events/{state['paid_event_id']}/register",
        headers=auth_headers(m1["token"]),
        json={"payment_method": "bkash", "transaction_id": trx},
    )
    assert r_bkash.status_code == 201, r_bkash.text
    assert r_bkash.json()["registration"]["status"] == "pending_payment"
    reg1_id = r_bkash.json()["registration"]["id"]

    # Duplicate bKash TrxID rejected (409)
    r_dup = requests.post(
        f"{BASE_URL}/api/events/{state['paid_event_id']}/register",
        headers=auth_headers(m2["token"]),
        json={"payment_method": "bkash", "transaction_id": trx},
    )
    assert r_dup.status_code == 409

    # Student 2 registers via Cash
    r_cash = requests.post(
        f"{BASE_URL}/api/events/{state['paid_event_id']}/register",
        headers=auth_headers(m2["token"]),
        json={"payment_method": "cash"},
    )
    assert r_cash.status_code == 201, r_cash.text

    # President approves Student 1's bKash payment
    app_pay = requests.post(
        f"{BASE_URL}/api/events/{state['paid_event_id']}/registrations/{reg1_id}/approve-payment",
        headers=auth_headers(pres["token"]),
        json={"payment_verified": True},
    )
    assert app_pay.status_code == 200, app_pay.text


def test_10_president_handover_and_dsw_assign(state):
    pres = state["users"][0]
    vp = state["users"][1]
    m1 = state["users"][2]
    club_id = state["club_id"]

    # President applies to hand over presidency to VP
    hand = requests.post(
        f"{BASE_URL}/api/clubs/{club_id}/request-president-change",
        headers=auth_headers(pres["token"]),
        json={"proposedEmail": vp["email"], "reason": "Graduating this semester, handing over to VP."},
    )
    assert hand.status_code == 201, hand.text

    # DSW lists pending handover requests and approves
    pending = requests.get(
        f"{BASE_URL}/api/admin/president-change-requests?status=pending",
        headers=auth_headers(state["admin_token"]),
    ).json()
    req_row = next((r for r in pending["requests"] if str(r["club_id"]) == str(club_id)), None)
    assert req_row is not None

    app_hand = requests.post(
        f"{BASE_URL}/api/admin/president-change-requests/{req_row['id']}/approve",
        headers=auth_headers(state["admin_token"]),
        json={"comment": "Approved by DSW."},
    )
    assert app_hand.status_code == 200, app_hand.text

    # DSW directly assigns m1 as president
    direct = requests.post(
        f"{BASE_URL}/api/admin/clubs/{club_id}/assign-president",
        headers=auth_headers(state["admin_token"]),
        json={"email": m1["email"]},
    )
    assert direct.status_code == 200, direct.text


def test_11_club_dissolution_cleanup(state):
    # Current president is m1 (from test_10)
    m1 = state["users"][2]
    club_id = state["club_id"]

    # Request dissolution
    del_req = requests.post(
        f"{BASE_URL}/api/clubs/{club_id}/request-deletion",
        headers=auth_headers(m1["token"]),
        json={"reason": f"Cleaning up mock test club {RUN_ID}."},
    )
    assert del_req.status_code == 201, del_req.text

    # Withdraw and resubmit
    cancel = requests.delete(
        f"{BASE_URL}/api/clubs/{club_id}/deletion-request",
        headers=auth_headers(m1["token"]),
    )
    assert cancel.status_code == 200

    del_req2 = requests.post(
        f"{BASE_URL}/api/clubs/{club_id}/request-deletion",
        headers=auth_headers(m1["token"]),
        json={"reason": f"Final dissolution cleanup for mock test club {RUN_ID}."},
    )
    assert del_req2.status_code == 201
    req_id = del_req2.json()["request"]["id"]

    # DSW approves dissolution -> mock club cleanly deleted
    dsw_del = requests.post(
        f"{BASE_URL}/api/admin/deletion-requests/{req_id}/approve",
        headers=auth_headers(state["admin_token"]),
        json={"comment": "Mock club cleaned up."},
    )
    assert dsw_del.status_code == 200, dsw_del.text
