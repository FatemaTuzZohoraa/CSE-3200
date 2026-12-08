# Frontend E2E Coverage — RUET Club Management System

Generated from source recon on 2026-12-04. This document maps every user-facing
feature to its route/page, the backend API it depends on, the existing test (if
any), and the test file that will cover it.

- Frontend: `frontend/` (React + Vite, `http://localhost:3000`)
- Backend: `backend/` (Express + TS, `http://localhost:5055`)
- Harness: `frontend-tests/` (pytest + Selenium, Brave/Chrome)
- Baseline tests: `test_signup.py`, `test_login.py`, `test_clubs.py`, `test_events.py`
- Legend: **Existing** = test already present; **Planned** = test to be added; `—` = none.

> Test IDs are `data-testid` attributes. Only attributes are added to the app —
> no behavior changes.

---

## 1. Auth, Account & Password

| Feature | Route / Page | API (file:line) | Existing | Planned |
|---|---|---|---|---|
| Signup validation (domain rules) | `/signup` `SignupPage.jsx` | `POST /api/auth/register` `auth.ts:58` | `test_signup_rejects_non_ruet_email` | — |
| Signup success + auto-verify | `/signup` `SignupPage.jsx` | `POST /api/auth/register` `auth.ts:58` | `test_signup_succeeds` | — |
| Email verification gate | `/login` `LoginPage.jsx` | `POST /api/auth/login` `auth.ts:333` | `test_login_blocked_until_verified_then_allowed` | — |
| Login wrong password | `/login` | `POST /api/auth/login` `auth.ts:333` | `test_wrong_password_shows_error` | — |
| Admin login redirect | `/login` → `/admin/review` | `POST /api/auth/login` `auth.ts:333` | `test_admin_login_redirects_to_admin_area` | — |
| Student blocked from admin routes | `/admin/review` `RouteGuards.jsx` | (client guard) | `test_student_cannot_see_admin_dashboard` | — |
| Forgot password → OTP | `/forgot-password` `ForgotPasswordPage.jsx` | `POST /api/auth/forgot-password` `auth.ts:475` | — | `test_profile_password.py` |
| Reset password with OTP | `/reset-password` `ResetPasswordPage.jsx` | `POST /api/auth/reset-password` `auth.ts:572` | — | `test_profile_password.py` |
| Profile display-name update | `/profile` `ProfilePage.jsx` | `PATCH /api/auth/profile` `auth.ts:432` | — | `test_profile_password.py` |
| Change password (old verified) | `/profile` | `POST /api/auth/change-password` `auth.ts:451` | — | `test_profile_password.py` |
| Profile memberships/achievements | `/profile` | `GET /api/clubs/my-memberships` `clubDashboard.ts:19`, `GET /api/clubs/my-achievements` `clubDashboard.ts:42` | — | `test_profile_password.py` |
| Verify email link | — (no page) | `GET /api/auth/verify/:token` `auth.ts:158` | — | backend-only (see §14) |
| Resend verification | — (no page) | `POST /api/auth/resend-verification` `auth.ts:239` | — | backend-only (see §14) |

---

## 2. Public Site & Clubs

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Home hero + stats | `/` `HomePage.jsx` | `GET /api/clubs/stats` `clubs.ts:182` | — | — (smoke optional) |
| Club directory (approved only) | `/clubs` `ClubsPage.jsx` | `GET /api/clubs` `clubs.ts:203` | `test_directory_shows_approved_clubs_and_hides_pending` | — |
| Club details page | `/clubs/:id` `ClubDetailsPage.jsx` | `GET /api/clubs/:id` `clubs.ts:461` | `test_club_details_page_opens` | — |
| Club announcements (details) | `/clubs/:id` | `GET /api/clubs/:id/announcements` `clubExtras.ts:22` | — | `test_events_admin.py` (show) |
| Club events (details) | `/clubs/:id` | **frontend calls `GET /api/events?clubId=` — mismatch** | — | See §13 |
| Club achievements (details) | `/clubs/:id` | **frontend calls `GET /api/clubs/:id/achievements` — 404** | — | See §13 |
| Create club | `/create-club` `CreateClubPage.jsx` | `POST /api/clubs` `clubs.ts:38` | — | `test_admin.py` (submission flow) |
| My club submissions | `/my-submissions` `MySubmissionsPage.jsx` / `MySubmissions.jsx` | `GET /api/clubs/mine` `clubs.ts:258`, `POST /api/clubs/:id/resubmit` `clubs.ts:585` | — | `test_admin.py` |
| Clubs I lead | `/manage-clubs` `ManageClubsPage.jsx` | `GET /api/clubs/mine` `clubs.ts:258`, `GET /api/clubs/:id/members/export` `exports.ts:81` | — | `test_events_admin.py` (export) |
| Club tools (announcements/members/transfer/delete) | `/clubs/:id/manage` `ClubToolsPage.jsx` | `GET /api/clubs/:id/members` `clubExtras.ts:108`, `POST /api/clubs/:id/announcements` `clubExtras.ts:42`, `DELETE /api/clubs/:id/announcements/:aid` `clubExtras.ts:79`, `DELETE /api/clubs/:id/members/:userId` `clubExtras.ts:127`, `POST /api/clubs/:id/transfer-presidency` `clubExtras.ts:168`, `POST /api/clubs/:id/request-deletion` `clubDeletion.ts:25` | — | `test_admin.py` |
| 404 page | `*` `NotFoundPage.jsx` | — | — | `test_events_admin.py` |

---

## 3. Membership Applications

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Join club (membership info + fee) | `/clubs/:id/apply` `ApplyToClubPage.jsx` | `GET /api/clubs/:id/membership-info` `memberships.ts:58` | — | `test_membership.py` |
| Submit application + payment method | `/clubs/:id/apply` | `POST /api/clubs/:id/applications` `memberships.ts:136` | — | `test_membership.py` |
| My applications list/status | `/my-applications` `MyApplicationsPage.jsx` | `GET /api/applications/mine` `memberships.ts:300` | — | `test_membership.py` |
| My clubs / leave club | `/my-clubs` `MyClubsPage.jsx` | `GET /api/clubs/joined` `clubs.ts:321`, `POST /api/clubs/:id/leave` `clubs.ts:388` | — | `test_membership.py` |
| President review applications | `/clubs/:id/applications` `ClubApplicationsPage.jsx` | `GET /api/clubs/:id/applications` `memberships.ts:334` | — | `test_membership.py` |
| Approve (requires payment verify) | `/clubs/:id/applications` | `POST /api/clubs/:id/applications/:applicationId/approve` `memberships.ts:383` | — | `test_membership.py` |
| Reject application | `/clubs/:id/applications` | `POST /api/clubs/:id/applications/:applicationId/reject` `memberships.ts:489` | — | `test_membership.py` |
| Membership fee settings | `/clubs/:id/applications` | `PATCH /api/clubs/:id/membership-settings` `memberships.ts:575` | — | `test_membership.py` |
| Direct join (legacy) | — (no UI) | `POST /api/clubs/:id/join` `clubs.ts:376` | — | backend-only (see §14) |

---

## 4. Events (Student)

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Event list | `/events` `EventsPage.jsx` | `GET /api/events` `events.ts:334` | — | `test_payments.py` (setup assertions) |
| Register (free) | `EventRegisterModal.jsx` | `POST /api/events/:id/register` `events.ts:468` | `test_student_can_register_for_event` | — |
| Full event blocks registration | `EventRegisterModal.jsx` | `POST /api/events/:id/register` `events.ts:468` | `test_full_event_blocks_registration` | — |
| Paid registration → pending | `EventRegisterModal.jsx` | `POST /api/events/:id/register` `events.ts:468` | — | `test_payments.py` |
| Submit/resubmit bKash trx | `EventRegisterModal.jsx` | `POST /api/events/:id/payment` `events.ts:585` | — | `test_payments.py` |
| Cancel own registration | `EventRegisterModal.jsx` | `POST /api/events/:id/cancel-registration` `events.ts:661` | — | `test_payments.py` |
| My event registrations | `/my-event-registrations` `MyEventRegistrationsPage.jsx` | `GET /api/events/my/registrations` `events.ts:404` | — | `test_payments.py`, `test_certificates.py` |
| Event details (single) | — (no direct UI call) | `GET /api/events/:id` `events.ts:437` | — | backend-only (see §14) |

---

## 5. Events (President / Host)

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Create event | `CreateEventModal.jsx` | `POST /api/events` `events.ts:177` | — | `test_events_admin.py` |
| Managed events list | `/manage-events` `ManageEventsPage.jsx` | `GET /api/events/managed` `events.ts:376` | — | `test_events_admin.py` |
| Edit event | `EditEventModal.jsx` | `PATCH /api/events/:id` `events.ts:726` | — | `test_events_admin.py` |
| Cancel event | `/manage-events` | `POST /api/events/:id/cancel` `events.ts:873` | — | `test_events_admin.py` |
| Registrations list (tabs) | `/manage-events/:id/registrations` `EventRegistrationsPage.jsx` | `GET /api/events/:id/registrations` `events.ts:895` | — | `test_events_admin.py` |
| Approve payment | `EventRegistrationsPage.jsx` | `POST /api/events/:id/registrations/:regId/approve-payment` `events.ts:936` | — | `test_payments.py` |
| Reject payment | `EventRegistrationsPage.jsx` | `POST .../reject-payment` `events.ts:1002` | — | `test_payments.py` |
| Export registrations | `EventRegistrationsPage.jsx` | `GET /api/events/:id/registrations/export` `exports.ts:26` | — | `test_events_admin.py` |
| Export club members | `/manage-clubs` | `GET /api/clubs/:id/members/export` `exports.ts:81` | — | `test_events_admin.py` |

---

## 6. Attendance & Certificates

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Mark/unmark attendance | `/manage-events/:id/registrations` | `POST /api/events/:id/registrations/:regId/attendance` `events.ts:1078` (requires `start_at <= NOW()`) | — | `test_attendance.py` |
| Quick check-in (QR/roll/regId) | `EventRegistrationsPage.jsx` | `POST /api/events/:id/attendance/quick-checkin` `events.ts:1155` | — | `test_attendance.py` |
| Attendance summary | `EventRegistrationsPage.jsx` | `GET /api/events/:id/attendance` `events.ts:1275` | — | `test_attendance.py` |
| Download certificate (attended only) | `/my-event-registrations` | `GET /api/events/:id/certificate` `exports.ts:130` | — | `test_certificates.py` |
| Verify certificate code | `AchievementShowcase.jsx` | `GET /api/certificates/verify/:code` `exports.ts:262` | — | `test_certificates.py` |

---

## 7. Notifications

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Notification list + unread count | `Navbar.jsx` / `NotificationDrawer.jsx` | `GET /api/notifications` `notifications.ts:8` | — | `test_notifications.py` |
| Mark one read | `NotificationDrawer.jsx` | `PATCH /api/notifications/:id/read` `notifications.ts:39` | — | `test_notifications.py` |
| Mark all read | `NotificationDrawer.jsx` | `POST /api/notifications/read-all` `notifications.ts:28` | — | `test_notifications.py` |

---

## 8. Achievements

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Public achievements wall | `/achievements` `AchievementsPage.jsx` / `AchievementShowcase.jsx` | `GET /api/achievements` `achievements.ts:45` | — | `test_achievements.py` |
| Add achievement (president) | `AchievementShowcase.jsx` | `POST /api/achievements` `achievements.ts:66` | — | `test_achievements.py` |
| Edit achievement (president) | `AchievementShowcase.jsx` | `PATCH /api/achievements/:id` `achievements.ts:111` | — | `test_achievements.py` |
| Delete achievement (president) | `AchievementShowcase.jsx` | `DELETE /api/achievements/:id` `achievements.ts:134` | — | `test_achievements.py` |
| DSW verify achievement | `/dsw/verifications` `DswVerificationsPage.jsx` | `POST /api/dsw/achievements/:id/verify` `dswVerifications.ts:49` | — | `test_admin.py` |
| DSW reject achievement | `/dsw/verifications` | `POST /api/dsw/achievements/:id/reject` `dswVerifications.ts:82` | — | `test_admin.py` |
| DSW achievements queue | `/dsw/verifications` | `GET /api/dsw/achievements` `dswVerifications.ts:32` | — | `test_admin.py` |

---

## 9. Dashboard, Analytics & Recommendations

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| My Portal dashboard | `/dashboard` `DashboardPage.jsx` | composes components below | — | `test_analytics.py` |
| Admin KPIs/charts | `AdminAnalytics.jsx` | `GET /api/analytics/admin` `analytics.ts:8` | — | `test_analytics.py` |
| Leader analytics | `LeaderAnalytics.jsx` | `GET /api/analytics/leader` `analytics.ts:69` | — | `test_analytics.py` |
| Recommended events | `LeaderAnalytics.jsx` | `GET /api/recommendations/events` `recommendations.ts:19` | — | `test_analytics.py` |
| Participation analytics | `ParticipationAnalytics.jsx` | `GET /api/recommendations/participation-analytics` `recommendations.ts:105` | — | `test_analytics.py` |
| User memberships/achievements widgets | `UserBriefDashboard.jsx` | `GET /api/clubs/my-memberships` `clubDashboard.ts:19`, `GET /api/clubs/my-achievements` `clubDashboard.ts:42` | — | `test_analytics.py` |

---

## 10. Admin (DSW) Portals

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Club review queue | `/admin/review` `AdminReviewPage.jsx` / `AdminClubReview.jsx` | `GET /api/admin/clubs` `adminClubs.ts:24` | admin redirect only | `test_admin.py` |
| Club detail for review | `/admin/review` | `GET /api/admin/clubs/:id` `adminClubs.ts:210` | — | `test_admin.py` |
| Approve / reject club | `/admin/review` | `POST /api/admin/clubs/:id/approve` `adminClubs.ts:270`, `POST .../reject` `adminClubs.ts:351` | — | `test_admin.py` |
| Suspend / reactivate club | `/admin/review` | `POST /api/admin/clubs/:id/suspend` `adminClubs.ts:439`, `POST .../reactivate` `adminClubs.ts:488` | — | `test_admin.py` |
| All clubs + filter | `/admin/clubs` `AdminAllClubsPage.jsx` | `GET /api/admin/clubs/all` `adminClubs.ts:76` | — | `test_admin.py` |
| Assign president | `/admin/clubs` | `POST /api/admin/clubs/:id/assign-president` `adminClubs.ts:536` | — | `test_admin.py` |
| Users list/search | `/admin/users` `AdminUsersPage.jsx` | `GET /api/admin/users` `adminClubs.ts:140` | — | `test_admin.py` |
| Change user role | `/admin/users` | `PATCH /api/admin/users/:id/role` `adminClubs.ts:176` | — | `test_admin.py` |
| Deletion requests queue | `/admin/review`, `/dsw/verifications` | `GET /api/admin/deletion-requests` `clubDeletion.ts:195` | — | `test_admin.py` |
| Approve / reject deletion | same | `POST .../:reqId/approve` `clubDeletion.ts:223`, `POST .../:reqId/reject` `clubDeletion.ts:347` | — | `test_admin.py` |
| President handover requests | `/admin/review` | `GET /api/admin/president-change-requests` `presidentHandover.ts:184`, `POST .../:requestId/approve` `presidentHandover.ts:211`, `.../reject` `presidentHandover.ts:321` | — | `test_admin.py` |

---

## 11. Club Admin Dashboard

| Feature | Route / Page | API | Existing | Planned |
|---|---|---|---|---|
| Club dashboard data | `/clubs/:id/dashboard` `ClubDashboardPage.jsx` | `GET /api/clubs/:id/dashboard` `clubDashboard.ts:66` | — | `test_events_admin.py` (smoke) |
| Add/update/remove dashboard member | `/clubs/:id/dashboard` | `POST /api/clubs/:id/dashboard/members` `clubDashboard.ts:130`, `PATCH .../:userId` `:184`, `DELETE .../:userId` `:235` | — | `test_events_admin.py` (real add/update/remove + role authorization) |
| Add dashboard achievement | `/clubs/:id/dashboard` | `POST /api/clubs/:id/dashboard/achievements` `clubDashboard.ts:276` | — | `test_achievements.py` |
| Request deletion / handover | `/clubs/:id/dashboard` | `POST /api/clubs/:id/request-deletion` `clubDeletion.ts:25`, `POST /api/clubs/:id/request-president-change` `presidentHandover.ts:23`, `GET /api/clubs/:id/deletion-request` `clubDeletion.ts:103`, `GET /api/clubs/:id/president-change-request` `presidentHandover.ts:109` | — | `test_admin.py` |
| Cancel deletion / handover request | `/clubs/:id/dashboard` | `DELETE /api/clubs/:id/deletion-request` `clubDeletion.ts:141`, `DELETE /api/clubs/:id/president-change-request` `presidentHandover.ts:148` | — | `test_admin.py` |
| Admin club list (mine) | — (no UI) | `GET /api/clubs/mine-admin` `clubDashboard.ts:346` | — | backend-only (see §14) |

---

## 12. Test File Plan

| File | Covers |
|---|---|
| `test_membership.py` | apply, my applications, president approve/reject, leave club, fee settings |
| `test_events_admin.py` | create/edit/cancel event (no image upload), managed list, registrations tabs, exports, dashboard member roles (add/update/remove), club announcements (post/show/delete), 404 page |
| `test_payments.py` | paid registration pending, trx submit/resubmit, cancel, approve/reject payment |
| `test_attendance.py` | attendance mark/unmark (past event), quick check-in, attendance summary |
| `test_certificates.py` | certificate download for attended, blocked for non-attended, verify code |
| `test_notifications.py` | list/unread, mark one/all read, recipient scoping (new event → club members only; payment approve/reject → student only; club review → submitter; non-member gets none) |
| `test_achievements.py` | public list, president add/edit/delete, pending-by-default (not public until verified), verify flow |
| `test_admin.py` | review approve/reject, all clubs, users/roles, DSW verify, deletion/handover queues |
| `test_analytics.py` | leadership/admin analytics, recommendations, dashboard widgets |
| `test_profile_password.py` | profile name, change password, forgot/reset via DB OTP |
| `test_permissions.py` | API-level authz: wrong-role 401/403 for admin endpoints, president-only endpoints (approve application, edit/cancel event, add achievement, approve payment), and cross-club president denial |

---

## 13. Mismatches

### 13.1 Frontend calls endpoints that do not exist (or wrong params)

| Location | Frontend call | Reality | Impact |
|---|---|---|---|
| `frontend/src/pages/ClubDetailsPage.jsx:32` | `GET /api/events?clubId=${id}` | Backend `GET /api/events` only reads `club_id` (`events.ts:343`); `clubId` is ignored, so it returns **all** visible events. `EVENT_COLUMNS` (`events.ts:33-57`) has no top-level `club_id`, but does include a `clubs` array (`events.ts:45-48`). The client then filters by `e.clubs[].id` (`ClubDetailsPage.jsx:39-42`) | **Display is correct**: the page still shows only this club's events because of the `clubs[]` client filter. The real impact is over-fetching (all visible events every load), not wrong content. Low severity. |
| `frontend/src/pages/ClubDetailsPage.jsx:31` | `GET /api/clubs/${id}/achievements` | No such route. Correct: `GET /api/achievements?club_id=${id}` (`achievements.ts:45`) | 404 swallowed by `.catch(() => ...)` → the "Verified Achievements" section always shows "No achievements recorded yet." Medium severity (feature silently dead). |
| `frontend/src/pages/EventsPage.jsx:7` | comment: "no /api/events route yet" | `GET /api/events` exists (`events.ts:334`) | Stale comment only (no behavior bug). |

### 13.2 Backend endpoints with no frontend caller

| Location | Endpoint | Notes |
|---|---|---|
| `backend/src/routes/auth.ts:158` | `GET /api/auth/verify/:token` | Signup auto-verifies (`auth.ts` register), no verification page. |
| `backend/src/routes/auth.ts:239` | `POST /api/auth/resend-verification` | No UI. |
| `backend/src/routes/clubs.ts:376` | `POST /api/clubs/:id/join` | UI uses membership applications instead. |
| `backend/src/routes/events.ts:437` | `GET /api/events/:id` | UI derives event data from list/managed responses. |
| `backend/src/routes/clubDashboard.ts:346` | `GET /api/clubs/mine-admin` | No UI consumer. |

### 13.3 Behavioral observations to watch (candidate xfails)

| Location | Observation |
|---|---|
| `backend/src/routes/auth.ts` register | Signup inserts `is_verified = TRUE`; "verify then login" cannot be reached via UI. |
| `backend/src/routes/auth.ts` signup domain check | Accepts `@gmail.com` OR `@student.ruet.ac.bd`. |
| `backend/src/routes/events.ts:1078+` attendance | Requires `start_at <= NOW()`; future-event attendance returns an error. Tests must use past events. |

### 13.4 Verified findings (read from code + live schema)

**(a) Club page events (`clubId` vs `club_id`).** Not a display bug.
`GET /api/events` reads `req.query.club_id` only (`events.ts:343`) and returns all
`VISIBLE` events. `EVENT_COLUMNS` exposes `organizer` and `clubs[]` but **no
top-level `club_id`** (`events.ts:33-57`). The client filter at
`ClubDetailsPage.jsx:39-42` checks `String(e.club_id) === String(id)` (always
false) **or** `(e.clubs || []).some(c => String(c.id) === String(id))` (works), so
the club's events still render correctly. Impact: extra payload / wasted query
only. Severity: **LOW**.

**(b) `achievements.status` default.** Migration `006` created the table without
`status`. Migration `008` (`008_club_roles_achievement_verification.sql:24`)
adds the column, backfills existing rows to `verified` (line 31), then sets
`DEFAULT 'pending'` and `NOT NULL` plus `CHECK (status IN
('pending','verified','rejected'))` (lines 34-38). Live DB confirmed:
`status text NOT NULL DEFAULT 'pending'`. `POST /api/achievements`
(`achievements.ts:78-82`) does **not** set `status`, so a president-added
achievement lands as `pending`; `GET /api/achievements` only returns
`a.status = 'verified'` (`achievements.ts:53`). **Therefore president-added
achievements are NOT publicly visible without DSW verification.** No HIGH
severity issue. (The separate club-page 404 in §13.1 still hides all
achievements on that page regardless of status.)

**(c) `recommendations.ts` 'approved' vs 'active'.** The premise does not hold.
`recommendations.ts` never references a membership *status*; it filters on
`club_members.left_at IS NULL` (`recommendations.ts:29, 44, 51, 129`). Live
schema shows `club_members` has **no `status` column** — only `club_id`,
`user_id`, `joined_at`, `left_at`, `member_role`, `position` (migration `008`
adds `member_role`/`position`). `'approved'` is a value of
`membership_applications.status` (migration `001:26-27`), not `club_members`.
`'active'` is **not** a stored value anywhere; it appears only in UI copy
("active members"). **No inconsistency exists; earlier flag withdrawn.**

---

## 14. Not Covered by Browser Tests (intentional)

These are backend-only or non-UI surfaces; they are documented here but not
driven through Selenium:

- `GET /api/auth/verify/:token`, `POST /api/auth/resend-verification` (no UI)
- `POST /api/clubs/:id/join` (legacy, no UI)
- `GET /api/events/:id` (no direct UI call)
- `GET /api/clubs/mine-admin` (no UI)
- PDF internals (certificate/export content is verified by HTTP status/content-type
  and DB state, not by parsing the rendered PDF).
