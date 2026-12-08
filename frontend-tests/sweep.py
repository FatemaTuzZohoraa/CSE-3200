#!/usr/bin/env python3
"""Remove leftover ZZTEST rows from the shared database.

Every row created by the E2E suite is branded with the ``ZZTEST`` prefix
(names/titles) or a ``zztest...@student.ruet.ac.bd`` email, so crashed runs can
be cleaned up safely. This script:

  * only ever touches rows that are ZZTEST-branded or that hang off such rows
    (never a broad DELETE / DROP / TRUNCATE);
  * deletes in a foreign-key-safe order, including the tables added by
    migrations 002-010;
  * supports ``--dry-run`` to report what would be removed without changing data.

Usage:
    frontend-tests/.venv/bin/python frontend-tests/sweep.py --dry-run
    frontend-tests/.venv/bin/python frontend-tests/sweep.py
"""

import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

import psycopg2  # noqa: E402

from helpers import get_database_url  # noqa: E402

PREFIX = "ZZTEST"
EMAIL_PATTERN = "zztest%"


# ---------------------------------------------------------------------------
# Small query helpers
# ---------------------------------------------------------------------------
def _any(col, ids):
    """Return an ``col = ANY(%s)`` clause, or None when the id set is empty."""
    if not ids:
        return None
    return (f"{col} = ANY(%s)", [sorted(ids)])


def _select_ids(cur, table, conditions):
    clauses, params = [], []
    for condition in conditions:
        if not condition:
            continue
        clauses.append(condition[0])
        params.extend(condition[1])
    if not clauses:
        return set()
    cur.execute(f"SELECT id FROM {table} WHERE " + " OR ".join(clauses), params)
    return {row[0] for row in cur.fetchall()}


def _count_composite(cur, table, conditions):
    clauses, params = [], []
    for condition in conditions:
        if not condition:
            continue
        clauses.append(condition[0])
        params.extend(condition[1])
    if not clauses:
        return 0
    cur.execute(f"SELECT COUNT(*) FROM {table} WHERE " + " OR ".join(clauses), params)
    return cur.fetchone()[0]


def _delete_ids(cur, table, ids):
    if not ids:
        return 0
    cur.execute(f"DELETE FROM {table} WHERE id = ANY(%s)", (sorted(ids),))
    return cur.rowcount


def _delete_composite(cur, table, conditions):
    clauses, params = [], []
    for condition in conditions:
        if not condition:
            continue
        clauses.append(condition[0])
        params.extend(condition[1])
    if not clauses:
        return 0
    cur.execute(f"DELETE FROM {table} WHERE " + " OR ".join(clauses), params)
    return cur.rowcount


def _collect(cur):
    """Resolve every ZZTEST-owned id, plus rows that depend on them."""
    users = _select_ids(cur, "users", [
        ("lower(email) LIKE %s", [EMAIL_PATTERN]),
        (f"upper(name) LIKE %s", [f"{PREFIX}%"]),
    ])
    clubs = _select_ids(cur, "clubs", [
        ("upper(name) LIKE %s", [f"{PREFIX}%"]),
    ])
    events = _select_ids(cur, "events", [
        ("upper(title) LIKE %s", [f"{PREFIX}%"]),
        _any("created_by", users),
    ])
    achievements = _select_ids(cur, "achievements", [
        ("upper(title) LIKE %s", [f"{PREFIX}%"]),
        _any("club_id", clubs),
        _any("created_by", users),
        _any("user_id", users),
    ])
    announcements = _select_ids(cur, "announcements", [
        ("upper(title) LIKE %s", [f"{PREFIX}%"]),
        _any("club_id", clubs),
        _any("created_by", users),
    ])
    applications = _select_ids(cur, "membership_applications", [
        _any("club_id", clubs),
        _any("user_id", users),
        _any("decided_by", users),
    ])
    registrations = _select_ids(cur, "event_registrations", [
        _any("event_id", events),
        _any("user_id", users),
        _any("checked_in_by", users),
    ])
    payments = _select_ids(cur, "payments", [
        _any("registration_id", registrations),
        _any("membership_application_id", applications),
        ("upper(transaction_id) LIKE %s", [f"{PREFIX}%"]),
    ])
    notifications = _select_ids(cur, "notifications", [
        _any("user_id", users),
        _any("announcement_id", announcements),
        ("upper(title) LIKE %s", [f"{PREFIX}%"]),
    ])
    status_history = _select_ids(cur, "club_status_history", [
        _any("club_id", clubs),
        _any("acted_by", users),
    ])
    deletion_requests = _select_ids(cur, "club_deletion_requests", [
        _any("club_id", clubs),
        _any("requested_by", users),
        _any("reviewed_by", users),
    ])
    handover_requests = _select_ids(cur, "president_handover_requests", [
        _any("club_id", clubs),
        _any("requested_by", users),
        _any("proposed_president_id", users),
        _any("reviewed_by", users),
    ])
    return {
        "users": users,
        "clubs": clubs,
        "events": events,
        "achievements": achievements,
        "announcements": announcements,
        "membership_applications": applications,
        "event_registrations": registrations,
        "payments": payments,
        "notifications": notifications,
        "club_status_history": status_history,
        "club_deletion_requests": deletion_requests,
        "president_handover_requests": handover_requests,
    }


def _composite_conditions(ids):
    return {
        "event_clubs": [
            _any("event_id", ids["events"]),
            _any("club_id", ids["clubs"]),
        ],
        "club_leaderships": [
            _any("club_id", ids["clubs"]),
            _any("user_id", ids["users"]),
        ],
        "club_members": [
            _any("club_id", ids["clubs"]),
            _any("user_id", ids["users"]),
        ],
    }


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    parser = argparse.ArgumentParser(description="Remove leftover ZZTEST rows.")
    parser.add_argument("--dry-run", action="store_true", help="report only; change nothing")
    args = parser.parse_args()

    connection = psycopg2.connect(get_database_url())
    connection.autocommit = False

    try:
        with connection.cursor() as cur:
            ids = _collect(cur)
            composites = _composite_conditions(ids)

            counts = {table: len(values) for table, values in ids.items()}
            for table, conditions in composites.items():
                counts[table] = _count_composite(cur, table, conditions)

            total = sum(counts.values())
            print(f"ZZTEST leftovers found: {total}")
            for table in [
                "users", "clubs", "events", "achievements", "announcements",
                "membership_applications", "event_registrations", "payments",
                "notifications", "club_status_history", "club_deletion_requests",
                "president_handover_requests", "event_clubs", "club_leaderships",
                "club_members",
            ]:
                print(f"  {table:28s} {counts.get(table, 0)}")

            if args.dry_run:
                print("\n--dry-run: nothing deleted.")
                connection.rollback()
                return 0

            if total == 0:
                connection.rollback()
                print("Nothing to delete.")
                return 0

            # Unlink nullable reviewer/checker references to test users on rows
            # that are not themselves ZZTEST-owned, so deleting the users cannot
            # be blocked by a foreign key.
            if ids["users"]:
                uids = sorted(ids["users"])
                cur.execute(
                    "UPDATE payments SET verified_by = NULL WHERE verified_by = ANY(%s)",
                    (uids,),
                )
                unlinked_payments = cur.rowcount
                cur.execute(
                    "UPDATE event_registrations SET checked_in_by = NULL "
                    "WHERE checked_in_by = ANY(%s)",
                    (uids,),
                )
                unlinked_regs = cur.rowcount
                if unlinked_payments or unlinked_regs:
                    print(f"Unlinked refs: payments={unlinked_payments}, "
                          f"registrations={unlinked_regs}")

            deleted = {}

            def wipe(table, values):
                deleted[table] = _delete_ids(cur, table, values)

            wipe("payments", ids["payments"])
            wipe("notifications", ids["notifications"])
            wipe("event_registrations", ids["event_registrations"])
            deleted["event_clubs"] = _delete_composite(cur, "event_clubs", composites["event_clubs"])
            wipe("achievements", ids["achievements"])
            wipe("announcements", ids["announcements"])
            wipe("membership_applications", ids["membership_applications"])
            wipe("club_status_history", ids["club_status_history"])
            wipe("club_deletion_requests", ids["club_deletion_requests"])
            wipe("president_handover_requests", ids["president_handover_requests"])
            wipe("events", ids["events"])
            deleted["club_leaderships"] = _delete_composite(
                cur, "club_leaderships", composites["club_leaderships"])
            deleted["club_members"] = _delete_composite(
                cur, "club_members", composites["club_members"])
            wipe("clubs", ids["clubs"])
            wipe("users", ids["users"])

            connection.commit()

            print("\nDeleted:")
            for table, n in deleted.items():
                print(f"  {table:28s} {n}")
            print(f"Total rows deleted: {sum(deleted.values())}")
            return 0
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


if __name__ == "__main__":
    raise SystemExit(main())
