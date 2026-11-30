import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate } from "../middleware/auth";

const router = express.Router();

/** GET /api/notifications  ->  my latest 50 + unread count */
router.get("/", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const list = await pool.query(
            `SELECT id, type, title, message, link, is_read, created_at
             FROM notifications WHERE user_id = $1
             ORDER BY created_at DESC, id DESC LIMIT 50`,
            [req.user!.id]
        );
        const unread = await pool.query(
            "SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND is_read = FALSE",
            [req.user!.id]
        );
        return res.json({ success: true, notifications: list.rows, unread: unread.rows[0].n });
    } catch (error) {
        console.error("[Notifications List Error]", error);
        return res.status(500).json({ success: false, message: "Could not load notifications." });
    }
});

/** POST /api/notifications/read-all */
router.post("/read-all", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        await pool.query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE", [req.user!.id]);
        return res.json({ success: true });
    } catch (error) {
        console.error("[Notifications Read All Error]", error);
        return res.status(500).json({ success: false, message: "Could not update notifications." });
    }
});

/** PATCH /api/notifications/:id/read  (only your own) */
router.patch("/:id/read", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid id" });

        await pool.query("UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2", [id, req.user!.id]);
        return res.json({ success: true });
    } catch (error) {
        console.error("[Notification Read Error]", error);
        return res.status(500).json({ success: false, message: "Could not update the notification." });
    }
});

export default router;
