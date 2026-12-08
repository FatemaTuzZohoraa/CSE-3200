import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate, requireAdmin } from "../middleware/auth";
import { notifyClubLeaders } from "../realtime";
import { LINKED_STUDENTS_SQL } from "../utils/achievementStudents";

const router = express.Router();

const cleanText = (v: any): string | null => {
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t.length === 0 ? null : t;
};

const SELECT_ACH = `
    SELECT a.id, a.club_id, c.name AS club_name,
           a.title, a.competition, a.rank_label, a.description,
           to_char(a.achieved_on, 'YYYY-MM-DD') AS achieved_on, a.level,
           a.proof_url, a.certificate_url,
           a.status, a.rejection_reason,
           a.user_id, u.name AS member_name, u.email AS member_email,
           ${LINKED_STUDENTS_SQL},
           sub.name AS submitted_by_name,
           to_char(a.submitted_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS submitted_at,
           to_char(a.verified_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS verified_at,
           vby.name AS verified_by_name
    FROM achievements a
    JOIN clubs c ON c.id = a.club_id
    LEFT JOIN users u ON u.id = a.user_id
    LEFT JOIN users sub ON sub.id = a.created_by
    LEFT JOIN users vby ON vby.id = a.verified_by`;

/** GET /api/dsw/achievements?status=pending|verified|rejected */
router.get("/achievements", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const status = cleanText(req.query.status as string) || "pending";
        if (!["pending", "verified", "rejected", "all"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid status filter." });
        }

        const where = status === "all" ? "" : `WHERE a.status = '${status}'`;
        const result = await pool.query(`${SELECT_ACH} ${where} ORDER BY a.submitted_at ASC, a.id ASC`);
        return res.json({ success: true, achievements: result.rows, status });
    } catch (error) {
        console.error("[DSW Achievements List Error]", error);
        return res.status(500).json({ success: false, message: "Could not load achievements." });
    }
});

/** POST /api/dsw/achievements/:id/verify */
router.post("/achievements/:id/verify", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid id." });

        const found = await pool.query(`SELECT id, club_id, title, status FROM achievements WHERE id = $1`, [id]);
        if (found.rows.length === 0) return res.status(404).json({ success: false, message: "Achievement not found." });
        if (found.rows[0].status !== "pending") {
            return res.status(409).json({ success: false, message: `Achievement is already ${found.rows[0].status}.` });
        }

        await pool.query(
            `UPDATE achievements SET status = 'verified', verified_by = $2, verified_at = NOW(),
                rejection_reason = NULL
             WHERE id = $1`,
            [id, req.user!.id]
        );

        void notifyClubLeaders(found.rows[0].club_id, {
            type: "achievement_review",
            title: "Achievement verified ✓",
            message: `Your achievement "${found.rows[0].title}" has been verified by DSW.`,
            link: `/clubs/${found.rows[0].club_id}`,
        });

        return res.json({ success: true, message: "Achievement verified." });
    } catch (error) {
        console.error("[DSW Verify Error]", error);
        return res.status(500).json({ success: false, message: "Could not verify achievement." });
    }
});

/** POST /api/dsw/achievements/:id/reject */
router.post("/achievements/:id/reject", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid id." });

        const reason = cleanText(req.body?.reason);
        if (!reason) return res.status(400).json({ success: false, message: "A rejection reason is required." });

        const found = await pool.query(`SELECT id, club_id, title, status FROM achievements WHERE id = $1`, [id]);
        if (found.rows.length === 0) return res.status(404).json({ success: false, message: "Achievement not found." });
        if (found.rows[0].status !== "pending") {
            return res.status(409).json({ success: false, message: `Achievement is already ${found.rows[0].status}.` });
        }

        await pool.query(
            `UPDATE achievements SET status = 'rejected', rejection_reason = $2,
                verified_by = $3, verified_at = NOW()
             WHERE id = $1`,
            [id, reason, req.user!.id]
        );

        void notifyClubLeaders(found.rows[0].club_id, {
            type: "achievement_review",
            title: "Achievement rejected",
            message: `Your achievement "${found.rows[0].title}" was rejected: ${reason}`,
            link: `/clubs/${found.rows[0].club_id}/dashboard`,
        });

        return res.json({ success: true, message: "Achievement rejected." });
    } catch (error) {
        console.error("[DSW Reject Error]", error);
        return res.status(500).json({ success: false, message: "Could not reject achievement." });
    }
});

/* ══════════════════════════════════════════════════════════════════════════ */
/*  ACHIEVEMENT DELETION REQUESTS                                            */
/* ══════════════════════════════════════════════════════════════════════════ */

/** GET /api/dsw/achievement-deletion-requests?status=pending|approved|rejected|all */
router.get("/achievement-deletion-requests", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const status = cleanText(req.query.status as string) || "pending";
        if (!["pending", "approved", "rejected", "all"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid status filter." });
        }

        const where = status === "all" ? "" : `WHERE adr.status = '${status}'`;
        const result = await pool.query(
            `SELECT adr.id, adr.achievement_id, adr.achievement_title, adr.club_id,
                    c.name AS club_name, adr.reason, adr.status, adr.admin_comment,
                    req_u.name AS requested_by_name, req_u.email AS requested_by_email,
                    rev_u.name AS reviewed_by_name,
                    to_char(adr.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
                    to_char(adr.reviewed_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS reviewed_at,
                    a.competition, a.rank_label, a.level,
                    to_char(a.achieved_on, 'YYYY-MM-DD') AS achieved_on
             FROM achievement_deletion_requests adr
             JOIN clubs c ON c.id = adr.club_id
             JOIN users req_u ON req_u.id = adr.requested_by
             LEFT JOIN users rev_u ON rev_u.id = adr.reviewed_by
             LEFT JOIN achievements a ON a.id = adr.achievement_id
             ${where}
             ORDER BY adr.created_at DESC, adr.id DESC`
        );
        return res.json({ success: true, requests: result.rows, status });
    } catch (error) {
        console.error("[DSW Achievement Deletion List Error]", error);
        return res.status(500).json({ success: false, message: "Could not load achievement deletion requests." });
    }
});

/** POST /api/dsw/achievement-deletion-requests/:id/approve */
router.post("/achievement-deletion-requests/:id/approve", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
            client.release();
            return res.status(400).json({ success: false, message: "Invalid id." });
        }

        await client.query("BEGIN");
        const found = await client.query(
            `SELECT id, achievement_id, achievement_title, club_id, status
             FROM achievement_deletion_requests WHERE id = $1 FOR UPDATE`,
            [id]
        );
        if (found.rows.length === 0) {
            await client.query("ROLLBACK");
            client.release();
            return res.status(404).json({ success: false, message: "Deletion request not found." });
        }
        const row = found.rows[0];
        if (row.status !== "pending") {
            await client.query("ROLLBACK");
            client.release();
            return res.status(409).json({ success: false, message: `Request is already ${row.status}.` });
        }

        await client.query(
            `UPDATE achievement_deletion_requests
             SET status = 'approved', reviewed_by = $2, reviewed_at = NOW()
             WHERE id = $1`,
            [id, req.user!.id]
        );

        if (row.achievement_id) {
            await client.query(`DELETE FROM achievements WHERE id = $1`, [row.achievement_id]);
        }
        await client.query("COMMIT");
        client.release();

        void notifyClubLeaders(row.club_id, {
            type: "achievement_review",
            title: "Achievement deletion approved",
            message: `DSW approved your request to delete "${row.achievement_title}".`,
            link: `/clubs/${row.club_id}/dashboard`,
        });

        return res.json({ success: true, message: "Achievement deletion approved and achievement removed." });
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        client.release();
        console.error("[DSW Achievement Deletion Approve Error]", error);
        return res.status(500).json({ success: false, message: "Could not approve deletion request." });
    }
});

/** POST /api/dsw/achievement-deletion-requests/:id/reject */
router.post("/achievement-deletion-requests/:id/reject", authenticate, requireAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid id." });

        const reason = cleanText(req.body?.reason);
        if (!reason) return res.status(400).json({ success: false, message: "A rejection reason is required." });

        const found = await pool.query(
            `SELECT id, achievement_title, club_id, status FROM achievement_deletion_requests WHERE id = $1`,
            [id]
        );
        if (found.rows.length === 0) return res.status(404).json({ success: false, message: "Deletion request not found." });
        if (found.rows[0].status !== "pending") {
            return res.status(409).json({ success: false, message: `Request is already ${found.rows[0].status}.` });
        }

        await pool.query(
            `UPDATE achievement_deletion_requests
             SET status = 'rejected', admin_comment = $2, reviewed_by = $3, reviewed_at = NOW()
             WHERE id = $1`,
            [id, reason, req.user!.id]
        );

        void notifyClubLeaders(found.rows[0].club_id, {
            type: "achievement_review",
            title: "Achievement deletion rejected",
            message: `DSW rejected your request to delete "${found.rows[0].achievement_title}": ${reason}`,
            link: `/clubs/${found.rows[0].club_id}/dashboard`,
        });

        return res.json({ success: true, message: "Deletion request rejected." });
    } catch (error) {
        console.error("[DSW Achievement Deletion Reject Error]", error);
        return res.status(500).json({ success: false, message: "Could not reject deletion request." });
    }
});

export default router;
