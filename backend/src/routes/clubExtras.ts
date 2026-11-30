import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate } from "../middleware/auth";
import { requireClubPresident } from "../middleware/clubAuth";
import { notify, notifyClubMembers } from "../realtime";

/**
 * Club announcements and member management.
 * Mounted at /api, so the paths below start with /clubs/:id/...
 */
const router = express.Router();

const cleanText = (value: any): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
};

// ---------- announcements ----------

/** GET /api/clubs/:id/announcements  (public, like the club profile) */
router.get("/clubs/:id/announcements", async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        if (!Number.isInteger(clubId)) return res.status(400).json({ success: false, message: "Invalid club id" });

        const result = await pool.query(
            `SELECT a.id, a.title, a.body, a.created_at, u.name AS author
             FROM announcements a JOIN users u ON u.id = a.created_by
             WHERE a.club_id = $1
             ORDER BY a.created_at DESC, a.id DESC LIMIT 30`,
            [clubId]
        );
        return res.json({ success: true, announcements: result.rows });
    } catch (error) {
        console.error("[Announcements List Error]", error);
        return res.status(500).json({ success: false, message: "Could not load announcements." });
    }
});

/** POST /api/clubs/:id/announcements  { title, body }  (president only) */
router.post("/clubs/:id/announcements", authenticate, requireClubPresident, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const title = cleanText(req.body?.title);
        const body = cleanText(req.body?.body);

        if (!title || !body) return res.status(400).json({ success: false, message: "Title and message are required." });
        if (title.length > 120) return res.status(400).json({ success: false, message: "Title must be 120 characters or fewer." });
        if (body.length > 2000) return res.status(400).json({ success: false, message: "Message must be 2000 characters or fewer." });

        const club = await pool.query("SELECT name, status FROM clubs WHERE id = $1", [clubId]);
        if (club.rows.length === 0 || club.rows[0].status !== "approved") {
            return res.status(404).json({ success: false, message: "Club not found" });
        }

        const result = await pool.query(
            `INSERT INTO announcements (club_id, title, body, created_by)
             VALUES ($1, $2, $3, $4) RETURNING id, title, body, created_at`,
            [clubId, title, body, req.user!.id]
        );

        void notifyClubMembers(clubId, {
            type: "announcement",
            title: `${club.rows[0].name}: ${title}`,
            message: body.length > 140 ? `${body.slice(0, 137)}...` : body,
            link: "/my-clubs",
            announcementId: result.rows[0].id
        });

        return res.status(201).json({ success: true, message: "Announcement posted.", announcement: result.rows[0] });
    } catch (error) {
        console.error("[Announcement Create Error]", error);
        return res.status(500).json({ success: false, message: "Could not post the announcement." });
    }
});

/** DELETE /api/clubs/:id/announcements/:aid  (president only) */
router.delete("/clubs/:id/announcements/:aid", authenticate, requireClubPresident, async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();
    try {
        const aid = Number(req.params.aid);
        if (!Number.isInteger(aid)) return res.status(400).json({ success: false, message: "Invalid announcement id" });

        await client.query("BEGIN");
        // Notifications point at the announcement, so they go first
        await client.query(
            "DELETE FROM notifications WHERE announcement_id = $1 AND announcement_id IN (SELECT id FROM announcements WHERE club_id = $2)",
            [aid, Number(req.params.id)]
        );
        const result = await client.query("DELETE FROM announcements WHERE id = $1 AND club_id = $2", [aid, Number(req.params.id)]);
        await client.query("COMMIT");

        if (result.rowCount === 0) return res.status(404).json({ success: false, message: "Announcement not found" });
        return res.json({ success: true, message: "Announcement deleted." });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error("[Announcement Delete Error]", error);
        return res.status(500).json({ success: false, message: "Could not delete the announcement." });
    } finally {
        client.release();
    }
});

// ---------- members ----------

/** GET /api/clubs/:id/members  (president only) */
router.get("/clubs/:id/members", authenticate, requireClubPresident, async (req: Request, res: Response): Promise<any> => {
    try {
        const result = await pool.query(
            `SELECT u.id AS user_id, u.name, u.email, m.joined_at,
                    EXISTS (SELECT 1 FROM club_leaderships l
                            WHERE l.club_id = m.club_id AND l.user_id = m.user_id AND l.ended_at IS NULL) AS is_president
             FROM club_members m JOIN users u ON u.id = m.user_id
             WHERE m.club_id = $1 AND m.left_at IS NULL
             ORDER BY is_president DESC, m.joined_at ASC`,
            [Number(req.params.id)]
        );
        return res.json({ success: true, members: result.rows });
    } catch (error) {
        console.error("[Members List Error]", error);
        return res.status(500).json({ success: false, message: "Could not load members." });
    }
});

/** DELETE /api/clubs/:id/members/:userId  (president only; the president cannot be removed) */
router.delete("/clubs/:id/members/:userId", authenticate, requireClubPresident, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const userId = Number(req.params.userId);
        if (!Number.isInteger(userId)) return res.status(400).json({ success: false, message: "Invalid user id" });

        const leader = await pool.query(
            "SELECT 1 FROM club_leaderships WHERE club_id = $1 AND user_id = $2 AND ended_at IS NULL",
            [clubId, userId]
        );
        if (leader.rows.length > 0) {
            return res.status(409).json({ success: false, message: "The president cannot be removed from the club." });
        }

        const result = await pool.query(
            `UPDATE club_members SET left_at = NOW()
             WHERE club_id = $1 AND user_id = $2 AND left_at IS NULL RETURNING user_id`,
            [clubId, userId]
        );
        if (result.rows.length === 0) return res.status(404).json({ success: false, message: "Member not found" });

        const club = await pool.query("SELECT name FROM clubs WHERE id = $1", [clubId]);
        void notify(userId, {
            type: "membership_decision",
            title: "Removed from a club",
            message: `You were removed from ${club.rows[0]?.name ?? "a club"} by its president.`,
            link: "/my-clubs"
        });

        return res.json({ success: true, message: "Member removed." });
    } catch (error) {
        console.error("[Member Remove Error]", error);
        return res.status(500).json({ success: false, message: "Could not remove the member." });
    }
});

/**
 * POST /api/clubs/:id/transfer-presidency
 * Body: { new_president_user_id: number }
 * Transfers the club presidency from the current president to another active member.
 */
router.post("/clubs/:id/transfer-presidency", authenticate, requireClubPresident, async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();
    try {
        const clubId = Number(req.params.id);
        const targetUserId = Number(req.body?.new_president_user_id);
        const currentPresidentId = Number(req.user!.id);

        if (!Number.isInteger(targetUserId)) {
            return res.status(400).json({ success: false, message: "Select a valid member to transfer the presidency to." });
        }
        if (targetUserId === currentPresidentId) {
            return res.status(409).json({ success: false, message: "You are already the president of this club." });
        }

        await client.query("BEGIN");

        const memberCheck = await client.query(
            `SELECT u.id, u.name
             FROM club_members m
             JOIN users u ON u.id = m.user_id
             WHERE m.club_id = $1 AND m.user_id = $2 AND m.left_at IS NULL`,
            [clubId, targetUserId]
        );
        if (memberCheck.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ success: false, message: "The selected student must be an active member of this club." });
        }

        const newPresident = memberCheck.rows[0];
        const clubRow = await client.query("SELECT name FROM clubs WHERE id = $1", [clubId]);
        const clubName = clubRow.rows[0]?.name || "the club";

        await client.query(
            "UPDATE club_leaderships SET ended_at = NOW() WHERE club_id = $1 AND ended_at IS NULL",
            [clubId]
        );

        await client.query(
            "INSERT INTO club_leaderships (club_id, user_id) VALUES ($1, $2)",
            [clubId, targetUserId]
        );

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'presidency_transferred', $3)`,
            [clubId, currentPresidentId, `Presidency transferred to ${newPresident.name}`]
        );

        await client.query("COMMIT");

        void notify(targetUserId, {
            type: "club_review",
            title: `You are now President of ${clubName}!`,
            message: `${req.user!.name} transferred the presidency of "${clubName}" to you.`,
            link: "/manage-clubs"
        });

        return res.json({
            success: true,
            message: `Presidency of "${clubName}" has been transferred to ${newPresident.name}.`
        });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error("[Transfer Presidency Error]", error);
        return res.status(500).json({ success: false, message: "Could not transfer presidency. Please try again." });
    } finally {
        client.release();
    }
});

export default router;
