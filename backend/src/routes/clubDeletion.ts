import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate, requireAdmin } from "../middleware/auth";
import { notify, notifyMany } from "../realtime";
import { removeLogo } from "../storage/logoStorage";

const router = express.Router();

const cleanText = (value: any): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
};

/** Helper: get all admin user ids */
async function getAdminIds(): Promise<number[]> {
    const r = await pool.query("SELECT id FROM users WHERE role = 'admin'");
    return r.rows.map((u: any) => u.id);
}

/**
 * POST /api/clubs/:id/request-deletion
 * President submits a deletion request for their club (requires DSW approval).
 */
router.post("/clubs/:id/request-deletion", authenticate, async (req: Request, res: Response): Promise<any> => {
    const clubId = Number(req.params.id);
    const userId = req.user!.id;
    const reason = cleanText(req.body?.reason);

    if (!Number.isInteger(clubId)) {
        return res.status(400).json({ success: false, message: "Invalid club id." });
    }
    if (!reason || reason.length < 5) {
        return res.status(400).json({ success: false, message: "Please provide a clear reason (at least 5 characters) for deleting the club." });
    }
    if (reason.length > 1000) {
        return res.status(400).json({ success: false, message: "Reason must be 1000 characters or fewer." });
    }

    // Verify the user is the current president of this club
    const leaderCheck = await pool.query(
        `SELECT c.id, c.name, c.status
         FROM club_leaderships cl
         JOIN clubs c ON c.id = cl.club_id
         WHERE cl.club_id = $1 AND cl.user_id = $2 AND cl.ended_at IS NULL`,
        [clubId, userId]
    );
    if (leaderCheck.rows.length === 0) {
        return res.status(403).json({ success: false, message: "Only the current president of this club can request its deletion." });
    }

    const club = leaderCheck.rows[0];

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const result = await client.query(
            `INSERT INTO club_deletion_requests (club_id, requested_by, reason)
             VALUES ($1, $2, $3)
             RETURNING id, club_id, reason, status, created_at`,
            [clubId, userId, reason]
        );

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'deletion_requested', $3)`,
            [clubId, userId, reason]
        );

        await client.query("COMMIT");

        // Notify all DSW admins in real-time
        const adminIds = await getAdminIds();
        void notifyMany(adminIds, {
            type: "club_deletion",
            title: `Club Deletion Request: ${club.name}`,
            message: `${req.user!.name} requested DSW permission to delete "${club.name}": ${reason}`,
            link: "/admin/review"
        });

        return res.status(201).json({
            success: true,
            message: "Deletion request sent to DSW for review. Your club will only be deleted once DSW approves.",
            request: result.rows[0]
        });
    } catch (err: any) {
        await client.query("ROLLBACK");
        if (err.code === "23505") {
            return res.status(409).json({ success: false, message: "A pending deletion request already exists for this club." });
        }
        console.error("[ClubDeletion] request error", err);
        return res.status(500).json({ success: false, message: "Could not submit deletion request. Please try again." });
    } finally {
        client.release();
    }
});

/**
 * GET /api/clubs/:id/deletion-request
 * President checks the status of their club's pending/latest deletion request.
 */
router.get("/clubs/:id/deletion-request", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const userId = req.user!.id;

        if (!Number.isInteger(clubId)) {
            return res.status(400).json({ success: false, message: "Invalid club id." });
        }

        const leaderCheck = await pool.query(
            `SELECT cl.id FROM club_leaderships cl WHERE cl.club_id = $1 AND cl.user_id = $2 AND cl.ended_at IS NULL`,
            [clubId, userId]
        );
        if (leaderCheck.rows.length === 0 && req.user!.role !== "admin") {
            return res.status(403).json({ success: false, message: "Access denied." });
        }

        const result = await pool.query(
            `SELECT dr.*, u.name AS reviewed_by_name
             FROM club_deletion_requests dr
             LEFT JOIN users u ON u.id = dr.reviewed_by
             WHERE dr.club_id = $1
             ORDER BY dr.created_at DESC, dr.id DESC
             LIMIT 1`,
            [clubId]
        );

        return res.json({ success: true, request: result.rows[0] || null });
    } catch (err) {
        console.error("[ClubDeletion] get error", err);
        return res.status(500).json({ success: false, message: "Could not load deletion request." });
    }
});

/**
 * DELETE /api/clubs/:id/deletion-request
 * President cancels their own pending deletion request before DSW acts.
 */
router.delete("/clubs/:id/deletion-request", authenticate, async (req: Request, res: Response): Promise<any> => {
    const clubId = Number(req.params.id);
    const userId = req.user!.id;

    if (!Number.isInteger(clubId)) {
        return res.status(400).json({ success: false, message: "Invalid club id." });
    }

    const leaderCheck = await pool.query(
        `SELECT cl.id FROM club_leaderships cl WHERE cl.club_id = $1 AND cl.user_id = $2 AND cl.ended_at IS NULL`,
        [clubId, userId]
    );
    if (leaderCheck.rows.length === 0) {
        return res.status(403).json({ success: false, message: "Only the current president can cancel the deletion request." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const updated = await client.query(
            `UPDATE club_deletion_requests
             SET status = 'cancelled', reviewed_at = NOW()
             WHERE club_id = $1 AND status = 'pending'
             RETURNING id`,
            [clubId]
        );

        if (updated.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ success: false, message: "No pending deletion request to cancel." });
        }

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'deletion_cancelled', 'President withdrew the deletion request')`,
            [clubId, userId]
        );

        await client.query("COMMIT");
        return res.json({ success: true, message: "Deletion request cancelled." });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("[ClubDeletion] cancel error", err);
        return res.status(500).json({ success: false, message: "Could not cancel deletion request." });
    } finally {
        client.release();
    }
});

/**
 * GET /api/admin/deletion-requests
 * Admin (DSW) lists club deletion requests (?status=pending|rejected|all, default pending).
 */
router.get("/admin/deletion-requests", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const status = cleanText(req.query.status) || "pending";
        const result = await pool.query(
            `SELECT dr.*,
                    c.name AS club_name, c.category, c.logo_url, c.advisor_name,
                    (SELECT COUNT(*)::int FROM club_members cm WHERE cm.club_id = c.id AND cm.left_at IS NULL) AS members_count,
                    u.name AS requested_by_name, u.email AS requested_by_email,
                    rv.name AS reviewed_by_name
             FROM club_deletion_requests dr
             JOIN clubs c ON c.id = dr.club_id
             JOIN users u ON u.id = dr.requested_by
             LEFT JOIN users rv ON rv.id = dr.reviewed_by
             WHERE ($1::text = 'all' OR dr.status = $1::text)
             ORDER BY dr.created_at DESC`,
            [status]
        );
        return res.json({ success: true, requests: result.rows });
    } catch (err) {
        console.error("[ClubDeletion] admin list error", err);
        return res.status(500).json({ success: false, message: "Could not load deletion requests." });
    }
});

/**
 * POST /api/admin/deletion-requests/:reqId/approve
 * DSW approves club deletion — all dependent rows and the club are permanently removed.
 */
router.post("/admin/deletion-requests/:reqId/approve", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    const reqId = Number(req.params.reqId);
    const adminId = req.user!.id;
    const comment = cleanText(req.body?.comment);

    if (!Number.isInteger(reqId)) {
        return res.status(400).json({ success: false, message: "Invalid request id." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const drResult = await client.query(
            `SELECT dr.*, c.name AS club_name, c.logo_url
             FROM club_deletion_requests dr
             JOIN clubs c ON c.id = dr.club_id
             WHERE dr.id = $1 AND dr.status = 'pending' FOR UPDATE`,
            [reqId]
        );
        if (drResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ success: false, message: "Pending deletion request not found." });
        }

        const dr = drResult.rows[0];
        const clubId = Number(dr.club_id);

        // Collect all current members (including president) so we can notify them after commit
        const membersResult = await client.query(
            "SELECT user_id FROM club_members WHERE club_id = $1 AND left_at IS NULL",
            [clubId]
        );
        const notifyUserIds = Array.from(
            new Set([dr.requested_by, ...membersResult.rows.map((r: any) => r.user_id)])
        );

        // 1. Events hosted solely by this club
        const soloEventsResult = await client.query(
            `SELECT ec.event_id
             FROM event_clubs ec
             WHERE ec.club_id = $1
               AND NOT EXISTS (
                   SELECT 1 FROM event_clubs other
                   WHERE other.event_id = ec.event_id AND other.club_id <> $1
               )`,
            [clubId]
        );
        const soloEventIds = soloEventsResult.rows.map((r: any) => r.event_id);

        if (soloEventIds.length > 0) {
            await client.query(
                `DELETE FROM payments
                 WHERE registration_id IN (
                     SELECT id FROM event_registrations WHERE event_id = ANY($1::bigint[])
                 )`,
                [soloEventIds]
            );
            await client.query("DELETE FROM event_registrations WHERE event_id = ANY($1::bigint[])", [soloEventIds]);
            await client.query("DELETE FROM event_clubs WHERE event_id = ANY($1::bigint[])", [soloEventIds]);
            await client.query("DELETE FROM events WHERE id = ANY($1::bigint[])", [soloEventIds]);
        }

        // Remove any remaining co-host links
        await client.query("DELETE FROM event_clubs WHERE club_id = $1", [clubId]);

        // 2. Announcements & their notifications
        await client.query(
            `DELETE FROM notifications
             WHERE announcement_id IN (SELECT id FROM announcements WHERE club_id = $1)`,
            [clubId]
        );
        await client.query("DELETE FROM announcements WHERE club_id = $1", [clubId]);

        // 3. Achievements
        await client.query("DELETE FROM achievements WHERE club_id = $1", [clubId]);

        // 4. Membership applications & their payments
        await client.query(
            `DELETE FROM payments
             WHERE membership_application_id IN (
                 SELECT id FROM membership_applications WHERE club_id = $1
             )`,
            [clubId]
        );
        await client.query("DELETE FROM membership_applications WHERE club_id = $1", [clubId]);

        // 5. Leaderships, members, history, deletion requests, and finally the club
        await client.query("DELETE FROM club_leaderships WHERE club_id = $1", [clubId]);
        await client.query("DELETE FROM club_members WHERE club_id = $1", [clubId]);
        await client.query("DELETE FROM club_status_history WHERE club_id = $1", [clubId]);
        await client.query("DELETE FROM club_deletion_requests WHERE club_id = $1", [clubId]);
        await client.query("DELETE FROM clubs WHERE id = $1", [clubId]);

        await client.query("COMMIT");

        if (dr.logo_url) {
            void removeLogo(dr.logo_url);
        }

        void notifyMany(notifyUserIds, {
            type: "club_deletion",
            title: `Club Deleted: ${dr.club_name}`,
            message: `"${dr.club_name}" has been permanently dissolved with DSW permission.${comment ? ` Note: ${comment}` : ""}`,
            link: "/clubs"
        });

        return res.json({
            success: true,
            message: `"${dr.club_name}" has been permanently deleted with DSW approval.`
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("[ClubDeletion] approve error", err);
        return res.status(500).json({ success: false, message: "Could not delete the club. Please try again." });
    } finally {
        client.release();
    }
});

/**
 * POST /api/admin/deletion-requests/:reqId/reject
 * DSW rejects the deletion request — club stays active, president is notified.
 */
router.post("/admin/deletion-requests/:reqId/reject", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    const reqId = Number(req.params.reqId);
    const adminId = req.user!.id;
    const comment = cleanText(req.body?.comment);

    if (!Number.isInteger(reqId)) {
        return res.status(400).json({ success: false, message: "Invalid request id." });
    }
    if (!comment) {
        return res.status(400).json({ success: false, message: "Please provide a reason for rejecting the deletion request." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const drResult = await client.query(
            `SELECT dr.*, c.name AS club_name
             FROM club_deletion_requests dr
             JOIN clubs c ON c.id = dr.club_id
             WHERE dr.id = $1 AND dr.status = 'pending' FOR UPDATE`,
            [reqId]
        );
        if (drResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ success: false, message: "Pending deletion request not found." });
        }
        const dr = drResult.rows[0];

        await client.query(
            `UPDATE club_deletion_requests
             SET status = 'rejected', admin_comment = $1, reviewed_by = $2, reviewed_at = NOW()
             WHERE id = $3`,
            [comment, adminId, reqId]
        );

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'deletion_rejected', $3)`,
            [dr.club_id, adminId, comment]
        );

        await client.query("COMMIT");

        void notify(dr.requested_by, {
            type: "club_deletion",
            title: `Deletion Request Declined: ${dr.club_name}`,
            message: `DSW declined the deletion request for "${dr.club_name}": ${comment}`,
            link: `/clubs/${dr.club_id}/manage`
        });

        return res.json({
            success: true,
            message: `Deletion request for "${dr.club_name}" was rejected. The club remains active.`
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("[ClubDeletion] reject error", err);
        return res.status(500).json({ success: false, message: "Could not reject the deletion request." });
    } finally {
        client.release();
    }
});

/**
 * GET /api/admin/users
 * List all users with optional search. Paginated (50/page).
 */
router.get("/admin/users", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
        const limit = 50;
        const offset = (page - 1) * limit;
        const search = cleanText(req.query.search) || "";

        const whereClause = search ? `WHERE name ILIKE $3 OR email ILIKE $3` : "";
        const params: any[] = search ? [limit, offset, `%${search}%`] : [limit, offset];

        const usersResult = await pool.query(
            `SELECT id, name, email, role, is_verified, created_at FROM users ${whereClause} ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
            params
        );
        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS count FROM users ${search ? "WHERE name ILIKE $1 OR email ILIKE $1" : ""}`,
            search ? [`%${search}%`] : []
        );

        return res.json({
            success: true,
            users: usersResult.rows,
            total: countResult.rows[0].count,
            page,
            limit
        });
    } catch (error) {
        console.error("[Admin Users Error]", error);
        return res.status(500).json({ success: false, message: "Could not load users." });
    }
});

/**
 * PATCH /api/admin/users/:id/role
 * Promote or demote a user between student and admin.
 */
router.patch("/admin/users/:id/role", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const targetId = Number(req.params.id);
        const { role } = req.body;

        if (!Number.isInteger(targetId)) {
            return res.status(400).json({ success: false, message: "Invalid user id." });
        }
        if (!["student", "admin"].includes(role)) {
            return res.status(400).json({ success: false, message: "Role must be 'student' or 'admin'." });
        }
        if (Number(targetId) === Number(req.user!.id)) {
            return res.status(400).json({ success: false, message: "You cannot change your own role." });
        }

        const result = await pool.query(
            "UPDATE users SET role = $1 WHERE id = $2 RETURNING id, name, email, role",
            [role, targetId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: "User not found." });
        }
        return res.json({ success: true, message: `${result.rows[0].name} is now ${role}.`, user: result.rows[0] });
    } catch (error) {
        console.error("[Admin Change Role Error]", error);
        return res.status(500).json({ success: false, message: "Could not update user role." });
    }
});

export default router;
