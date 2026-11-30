import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate, requireAdmin } from "../middleware/auth";
import { notifyClubLeaders } from "../realtime";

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

export default router;
