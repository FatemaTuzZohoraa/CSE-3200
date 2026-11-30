import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate, requireAdmin } from "../middleware/auth";
import { notify, notifyMany } from "../realtime";

const router = express.Router();

const cleanText = (value: any): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
};

async function getAdminIds(): Promise<number[]> {
    const r = await pool.query("SELECT id FROM users WHERE role = 'admin'");
    return r.rows.map((u: any) => u.id);
}

/**
 * POST /api/clubs/:id/request-president-change
 * Current club president submits an application to DSW to transfer presidency to another student.
 */
router.post("/clubs/:id/request-president-change", authenticate, async (req: Request, res: Response): Promise<any> => {
    const clubId = Number(req.params.id);
    const userId = req.user!.id;
    const proposedEmail = (req.body?.proposedEmail || "").toLowerCase().trim();
    const reason = cleanText(req.body?.reason);

    if (!Number.isInteger(clubId)) {
        return res.status(400).json({ success: false, message: "Invalid club id." });
    }
    if (!proposedEmail) {
        return res.status(400).json({ success: false, message: "Please provide the successor student's EduMail." });
    }
    if (!reason || reason.length < 5) {
        return res.status(400).json({ success: false, message: "Please provide an application reason (at least 5 characters)." });
    }
    if (reason.length > 1000) {
        return res.status(400).json({ success: false, message: "Reason must be 1000 characters or fewer." });
    }

    // Verify caller is current president
    const leaderCheck = await pool.query(
        `SELECT c.id, c.name
         FROM club_leaderships cl
         JOIN clubs c ON c.id = cl.club_id
         WHERE cl.club_id = $1 AND cl.user_id = $2 AND cl.ended_at IS NULL`,
        [clubId, userId]
    );
    if (leaderCheck.rows.length === 0) {
        return res.status(403).json({ success: false, message: "Only the current president of this club can submit a handover application." });
    }
    const club = leaderCheck.rows[0];

    // Look up proposed successor
    const targetUser = await pool.query(
        `SELECT id, name, email, role, is_verified FROM users WHERE email = $1`,
        [proposedEmail]
    );
    if (targetUser.rows.length === 0) {
        return res.status(404).json({ success: false, message: "No registered student found with that EduMail." });
    }
    const successor = targetUser.rows[0];
    if (Number(successor.id) === Number(userId)) {
        return res.status(400).json({ success: false, message: "You are already the president of this club." });
    }
    if (successor.role === "admin") {
        return res.status(400).json({ success: false, message: "DSW/Admin accounts cannot be assigned as club president." });
    }

    try {
        const result = await pool.query(
            `INSERT INTO president_handover_requests (club_id, requested_by, proposed_president_id, reason)
             VALUES ($1, $2, $3, $4)
             RETURNING id, club_id, proposed_president_id, reason, status, created_at`,
            [clubId, userId, successor.id, reason]
        );

        const adminIds = await getAdminIds();
        void notifyMany(adminIds, {
            type: "president_handover",
            title: `President Handover Request: ${club.name}`,
            message: `${req.user!.name} applied to transfer presidency of "${club.name}" to ${successor.name} (${successor.email}).`,
            link: "/admin/review"
        });

        return res.status(201).json({
            success: true,
            message: `Handover application sent to DSW to transfer presidency to ${successor.name}.`,
            request: {
                ...result.rows[0],
                proposed_name: successor.name,
                proposed_email: successor.email
            }
        });
    } catch (err: any) {
        if (err.code === "23505") {
            return res.status(409).json({ success: false, message: "A pending president handover application already exists for this club." });
        }
        console.error("[PresidentHandover] request error", err);
        return res.status(500).json({ success: false, message: "Could not submit handover application." });
    }
});

/**
 * GET /api/clubs/:id/president-change-request
 * Current president (or admin) checks latest handover request for this club.
 */
router.get("/clubs/:id/president-change-request", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const userId = req.user!.id;

        if (!Number.isInteger(clubId)) {
            return res.status(400).json({ success: false, message: "Invalid club id." });
        }

        const leaderCheck = await pool.query(
            `SELECT id FROM club_leaderships WHERE club_id = $1 AND user_id = $2 AND ended_at IS NULL`,
            [clubId, userId]
        );
        if (leaderCheck.rows.length === 0 && req.user!.role !== "admin") {
            return res.status(403).json({ success: false, message: "Access denied." });
        }

        const result = await pool.query(
            `SELECT r.id, r.club_id, r.reason, r.status, r.admin_comment, r.created_at, r.reviewed_at,
                    u.id AS proposed_president_id, u.name AS proposed_name, u.email AS proposed_email
             FROM president_handover_requests r
             JOIN users u ON u.id = r.proposed_president_id
             WHERE r.club_id = $1
             ORDER BY r.created_at DESC
             LIMIT 1`,
            [clubId]
        );

        return res.json({ success: true, request: result.rows[0] || null });
    } catch (err) {
        console.error("[PresidentHandover] get error", err);
        return res.status(500).json({ success: false, message: "Could not load handover status." });
    }
});

/**
 * DELETE /api/clubs/:id/president-change-request
 * Current president withdraws their pending handover application.
 */
router.delete("/clubs/:id/president-change-request", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const userId = req.user!.id;

        const leaderCheck = await pool.query(
            `SELECT id FROM club_leaderships WHERE club_id = $1 AND user_id = $2 AND ended_at IS NULL`,
            [clubId, userId]
        );
        if (leaderCheck.rows.length === 0) {
            return res.status(403).json({ success: false, message: "Only the current president can withdraw this application." });
        }

        const updated = await pool.query(
            `UPDATE president_handover_requests
             SET status = 'cancelled'
             WHERE club_id = $1 AND status = 'pending'
             RETURNING id`,
            [clubId]
        );

        if (updated.rows.length === 0) {
            return res.status(404).json({ success: false, message: "No pending handover application found." });
        }

        return res.json({ success: true, message: "Handover application withdrawn." });
    } catch (err) {
        console.error("[PresidentHandover] cancel error", err);
        return res.status(500).json({ success: false, message: "Could not withdraw application." });
    }
});

/**
 * GET /api/admin/president-change-requests
 * DSW views president handover applications.
 */
router.get("/admin/president-change-requests", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const status = (req.query.status as string) || "pending";
        const result = await pool.query(
            `SELECT r.id, r.club_id, c.name AS club_name,
                    r.requested_by, cur.name AS current_president_name, cur.email AS current_president_email,
                    r.proposed_president_id, prop.name AS proposed_name, prop.email AS proposed_email,
                    r.reason, r.status, r.admin_comment, r.created_at, r.reviewed_at
             FROM president_handover_requests r
             JOIN clubs c ON c.id = r.club_id
             JOIN users cur ON cur.id = r.requested_by
             JOIN users prop ON prop.id = r.proposed_president_id
             WHERE r.status = $1
             ORDER BY r.created_at ASC`,
            [status]
        );
        return res.json({ success: true, requests: result.rows });
    } catch (err) {
        console.error("[PresidentHandover] admin list error", err);
        return res.status(500).json({ success: false, message: "Could not load president handover requests." });
    }
});

/**
 * POST /api/admin/president-change-requests/:requestId/approve
 * DSW approves handover: transfers club_leaderships and club_members president role.
 */
router.post("/admin/president-change-requests/:requestId/approve", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    const requestId = Number(req.params.requestId);
    const adminId = req.user!.id;
    const comment = cleanText(req.body?.comment);

    if (!Number.isInteger(requestId)) {
        return res.status(400).json({ success: false, message: "Invalid request id." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const reqRow = await client.query(
            `SELECT r.*, c.name AS club_name, prop.name AS proposed_name, cur.name AS current_name
             FROM president_handover_requests r
             JOIN clubs c ON c.id = r.club_id
             JOIN users prop ON prop.id = r.proposed_president_id
             JOIN users cur ON cur.id = r.requested_by
             WHERE r.id = $1
             FOR UPDATE`,
            [requestId]
        );

        if (reqRow.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ success: false, message: "Handover request not found." });
        }

        const r = reqRow.rows[0];
        if (r.status !== "pending") {
            await client.query("ROLLBACK");
            return res.status(400).json({ success: false, message: `Request is already ${r.status}.` });
        }

        // End current active leadership
        await client.query(
            `UPDATE club_leaderships SET ended_at = NOW() WHERE club_id = $1 AND ended_at IS NULL`,
            [r.club_id]
        );

        // Downgrade previous president's member_role to 'member' if still active
        await client.query(
            `UPDATE club_members SET member_role = 'member'
             WHERE club_id = $1 AND user_id = $2 AND left_at IS NULL AND member_role = 'president'`,
            [r.club_id, r.requested_by]
        );

        // Ensure new president is an active member with member_role = 'president' BEFORE inserting club_leaderships (FK requirement)
        await client.query(
            `INSERT INTO club_members (club_id, user_id, member_role)
             VALUES ($1, $2, 'president')
             ON CONFLICT (club_id, user_id)
             DO UPDATE SET member_role = 'president', left_at = NULL`,
            [r.club_id, r.proposed_president_id]
        );

        // Assign new president in club_leaderships
        await client.query(
            `INSERT INTO club_leaderships (club_id, user_id, started_at) VALUES ($1, $2, NOW())`,
            [r.club_id, r.proposed_president_id]
        );

        // Mark request approved
        await client.query(
            `UPDATE president_handover_requests
             SET status = 'approved', admin_comment = $1, reviewed_by = $2, reviewed_at = NOW()
             WHERE id = $3`,
            [comment, adminId, requestId]
        );

        // Record status history
        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'presidency_transferred', $3)`,
            [r.club_id, adminId, `Presidency transferred from ${r.current_name} to ${r.proposed_name}.${comment ? " " + comment : ""}`]
        );

        await client.query("COMMIT");

        void notify(r.requested_by, {
            type: "president_handover",
            title: `Presidency Handover Approved: ${r.club_name}`,
            message: `DSW approved your handover application. ${r.proposed_name} is now president of "${r.club_name}".`,
            link: "/my-clubs"
        });
        void notify(r.proposed_president_id, {
            type: "president_handover",
            title: `You are now President of ${r.club_name}`,
            message: `DSW approved the presidency handover for "${r.club_name}". You now have full president access.`,
            link: `/clubs/${r.club_id}/dashboard`
        });

        return res.json({
            success: true,
            message: `Presidency of "${r.club_name}" transferred to ${r.proposed_name}.`
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("[PresidentHandover] approve error", err);
        return res.status(500).json({ success: false, message: "Could not approve handover request." });
    } finally {
        client.release();
    }
});

/**
 * POST /api/admin/president-change-requests/:requestId/reject
 * DSW rejects handover application.
 */
router.post("/admin/president-change-requests/:requestId/reject", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    const requestId = Number(req.params.requestId);
    const adminId = req.user!.id;
    const comment = cleanText(req.body?.comment);

    if (!Number.isInteger(requestId)) {
        return res.status(400).json({ success: false, message: "Invalid request id." });
    }
    if (!comment || comment.length < 3) {
        return res.status(400).json({ success: false, message: "Please provide a reason for rejecting this handover application." });
    }

    try {
        const updated = await pool.query(
            `UPDATE president_handover_requests
             SET status = 'rejected', admin_comment = $1, reviewed_by = $2, reviewed_at = NOW()
             WHERE id = $3 AND status = 'pending'
             RETURNING id, club_id, requested_by`,
            [comment, adminId, requestId]
        );
        if (updated.rows.length === 0) {
            return res.status(404).json({ success: false, message: "Pending handover request not found." });
        }

        const r = updated.rows[0];
        const clubRes = await pool.query("SELECT name FROM clubs WHERE id = $1", [r.club_id]);
        const clubName = clubRes.rows[0]?.name || "your club";

        void notify(r.requested_by, {
            type: "president_handover",
            title: `Handover Application Rejected: ${clubName}`,
            message: `DSW rejected your president handover application: ${comment}`,
            link: `/clubs/${r.club_id}/dashboard`
        });

        return res.json({ success: true, message: "Handover application rejected." });
    } catch (err) {
        console.error("[PresidentHandover] reject error", err);
        return res.status(500).json({ success: false, message: "Could not reject handover request." });
    }
});

export default router;
