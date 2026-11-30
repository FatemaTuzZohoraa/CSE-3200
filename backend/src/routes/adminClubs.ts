import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate, requireAdmin } from "../middleware/auth";
import { notify, notifyClubLeaders } from "../realtime";

const router = express.Router();

// Every route in this file needs a valid login AND role = 'admin'.
router.use(authenticate, requireAdmin);

const cleanText = (value: any): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
};

/**
 * GET /api/admin/clubs
 * Review queue for the DSW / admin.
 *
 * With no query it returns pending clubs, which is the default review screen.
 * Pass ?status=approved, ?status=rejected, or ?status=suspended to look at the other buckets.
 */
router.get("/", async (req: Request, res: Response): Promise<any> => {
    try {
        const requestedStatus = cleanText(req.query.status) || "pending";
        const allowedStatuses = ["pending", "approved", "rejected", "suspended"];

        if (!allowedStatuses.includes(requestedStatus)) {
            return res.status(400).json({
                success: false,
                message: "Status must be one of: pending, approved, rejected, suspended"
            });
        }

        const result = await pool.query(
            `SELECT c.id, c.name, c.description, c.category, c.logo_url,
                    c.advisor_name, c.advisor_email, c.advisor_department,
                    c.status, c.created_at,
                    u.name AS submitted_by_name,
                    u.email AS submitted_by_email
             FROM clubs c
             LEFT JOIN LATERAL (
                 SELECT h.acted_by
                 FROM club_status_history h
                 WHERE h.club_id = c.id AND h.action IN ('submitted', 'resubmitted')
                 ORDER BY h.created_at ASC, h.id ASC
                 LIMIT 1
             ) first_submission ON TRUE
             LEFT JOIN users u ON u.id = first_submission.acted_by
             WHERE c.status = $1
             ORDER BY c.created_at ASC`,
            [requestedStatus]
        );

        return res.json({
            success: true,
            message: `${result.rows.length} ${requestedStatus} club(s) found`,
            clubs: result.rows
        });

    } catch (error) {
        console.error("[Admin List Clubs Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not load the review queue. Please try again."
        });
    }
});

/**
 * GET /api/admin/clubs/all
 * All clubs (any status), paginated, with optional status filter.
 * Declared BEFORE /:id so "all" is not parsed as a numeric club id.
 */
router.get("/all", async (req: Request, res: Response): Promise<any> => {
    try {
        const status = cleanText(req.query.status);
        const validStatuses = ["pending", "approved", "rejected", "suspended"];
        const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
        const limit = 20;
        const offset = (page - 1) * limit;

        const hasStatus = Boolean(status && validStatuses.includes(status));
        const whereClause = hasStatus ? "WHERE c.status = $3" : "";
        const params: any[] = hasStatus ? [limit, offset, status] : [limit, offset];

        const result = await pool.query(
            `SELECT c.id, c.name, c.category, c.logo_url, c.status, c.created_at,
                    COALESCE(u.name, pres.name, 'Unknown') AS submitted_by_name,
                    pres.name AS president_name,
                    pres.email AS president_email,
                    (SELECT COUNT(*)::int FROM club_members cm WHERE cm.club_id = c.id AND cm.left_at IS NULL) AS members_count,
                    EXISTS (
                        SELECT 1 FROM club_deletion_requests dr
                        WHERE dr.club_id = c.id AND dr.status = 'pending'
                    ) AS has_pending_deletion
             FROM clubs c
             LEFT JOIN LATERAL (
                 SELECT h.acted_by
                 FROM club_status_history h
                 WHERE h.club_id = c.id AND h.action IN ('submitted', 'resubmitted')
                 ORDER BY h.created_at ASC, h.id ASC
                 LIMIT 1
             ) first_submission ON TRUE
             LEFT JOIN users u ON u.id = first_submission.acted_by
             LEFT JOIN LATERAL (
                 SELECT pu.name, pu.email
                 FROM club_leaderships cl
                 JOIN users pu ON pu.id = cl.user_id
                 WHERE cl.club_id = c.id AND cl.ended_at IS NULL
                 LIMIT 1
             ) pres ON TRUE
             ${whereClause}
             ORDER BY c.created_at DESC LIMIT $1 OFFSET $2`,
            params
        );
        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS count FROM clubs c ${ hasStatus ? "WHERE c.status = $1" : "" }`,
            hasStatus ? [status] : []
        );

        return res.json({
            success: true,
            clubs: result.rows,
            total: countResult.rows[0].count,
            page,
            limit
        });
    } catch (error) {
        console.error("[Admin All Clubs Error]", error);
        return res.status(500).json({ success: false, message: "Could not load clubs." });
    }
});

/**
 * GET /api/admin/clubs/users
 * List all users with optional search. Paginated (50/page).
 */
router.get("/users", async (req: Request, res: Response): Promise<any> => {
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
 * PATCH /api/admin/clubs/users/:id/role
 * Promote or demote a user between student and admin.
 */
router.patch("/users/:id/role", async (req: Request, res: Response): Promise<any> => {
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

/**
 * GET /api/admin/clubs/:id
 * Full submission detail for review, including the full status history.
 * Admins can see any status here, not just approved ones.
 */
router.get("/:id", async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);

        if (!Number.isInteger(clubId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid club id"
            });
        }

        const clubResult = await pool.query(
            `SELECT c.id, c.name, c.description, c.category, c.logo_url,
                    c.advisor_name, c.advisor_email, c.advisor_department,
                    c.status, c.created_at,
                    (SELECT COUNT(*) FROM club_members m
                      WHERE m.club_id = c.id AND m.left_at IS NULL) AS members_count
             FROM clubs c
             WHERE c.id = $1`,
            [clubId]
        );

        if (clubResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Club not found"
            });
        }

        // The audit trail. Ordered oldest first so it reads as a timeline.
        const historyResult = await pool.query(
            `SELECT h.id, h.action, h.comment, h.created_at,
                    u.name AS acted_by_name, u.role AS acted_by_role
             FROM club_status_history h
             JOIN users u ON u.id = h.acted_by
             WHERE h.club_id = $1
             ORDER BY h.created_at ASC, h.id ASC`,
            [clubId]
        );

        return res.json({
            success: true,
            message: "Club found",
            club: clubResult.rows[0],
            history: historyResult.rows
        });

    } catch (error) {
        console.error("[Admin Club Detail Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not load this club. Please try again."
        });
    }
});

/**
 * POST /api/admin/clubs/:id/approve
 * pending -> approved, then append an 'approved' history row.
 */
router.post("/:id/approve", async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();

    try {
        const clubId = Number(req.params.id);
        const adminId = req.user!.id;
        const comment = cleanText(req.body?.comment);

        if (!Number.isInteger(clubId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid club id"
            });
        }

        await client.query("BEGIN");

        const clubResult = await client.query(
            `UPDATE clubs
             SET status = 'approved'
             WHERE id = $1 AND status = 'pending'
             RETURNING id, name, status`,
            [clubId]
        );

        if (clubResult.rows.length === 0) {
            await client.query("ROLLBACK");

            const exists = await pool.query("SELECT status FROM clubs WHERE id = $1", [clubId]);

            if (exists.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Club not found"
                });
            }

            return res.status(409).json({
                success: false,
                message: `This club is already "${exists.rows[0].status}" and cannot be approved again.`
            });
        }

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'approved', $3)`,
            [clubId, adminId, comment || "Approved by administrator"]
        );

        await client.query("COMMIT");

        void notifyClubLeaders(clubId, {
            type: "club_review",
            title: "Club approved",
            message: `"${clubResult.rows[0].name}" was approved and is now public.`,
            link: "/manage-clubs"
        });

        return res.json({
            success: true,
            message: `"${clubResult.rows[0].name}" has been approved and is now publicly visible.`,
            club: clubResult.rows[0]
        });

    } catch (error) {
        await client.query("ROLLBACK");
        console.error("[Approve Club Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not approve this club. Please try again."
        });

    } finally {
        client.release();
    }
});

/**
 * POST /api/admin/clubs/:id/reject
 * pending -> rejected, then append a 'rejected' history row holding the reason.
 */
router.post("/:id/reject", async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();

    try {
        const clubId = Number(req.params.id);
        const adminId = req.user!.id;
        const comment = cleanText(req.body?.comment);

        if (!Number.isInteger(clubId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid club id"
            });
        }

        if (!comment) {
            return res.status(400).json({
                success: false,
                message: "A rejection reason is required"
            });
        }

        await client.query("BEGIN");

        const clubResult = await client.query(
            `UPDATE clubs
             SET status = 'rejected'
             WHERE id = $1 AND status = 'pending'
             RETURNING id, name, status`,
            [clubId]
        );

        if (clubResult.rows.length === 0) {
            await client.query("ROLLBACK");

            const exists = await pool.query("SELECT status FROM clubs WHERE id = $1", [clubId]);

            if (exists.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Club not found"
                });
            }

            return res.status(409).json({
                success: false,
                message: `This club is already "${exists.rows[0].status}" and cannot be rejected again.`
            });
        }

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'rejected', $3)`,
            [clubId, adminId, comment]
        );

        await client.query("COMMIT");

        void notifyClubLeaders(clubId, {
            type: "club_review",
            title: "Club rejected",
            message: `"${clubResult.rows[0].name}" was rejected${comment ? `: ${comment}` : "."}`,
            link: "/my-submissions"
        });

        return res.json({
            success: true,
            message: `"${clubResult.rows[0].name}" has been rejected. The student can now see your reason.`,
            club: clubResult.rows[0]
        });

    } catch (error) {
        await client.query("ROLLBACK");
        console.error("[Reject Club Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not reject this club. Please try again."
        });

    } finally {
        client.release();
    }
});

/**
 * POST /api/admin/clubs/:id/suspend
 * approved -> suspended (hides club from public directory until reactivated).
 */
router.post("/:id/suspend", async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();
    try {
        const clubId = Number(req.params.id);
        const comment = cleanText(req.body?.comment);

        if (!Number.isInteger(clubId)) return res.status(400).json({ success: false, message: "Invalid club id" });
        if (!comment) return res.status(400).json({ success: false, message: "Please provide a reason for suspending the club." });

        await client.query("BEGIN");
        const clubResult = await client.query(
            `UPDATE clubs SET status = 'suspended' WHERE id = $1 AND status = 'approved' RETURNING id, name, status`,
            [clubId]
        );
        if (clubResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(409).json({ success: false, message: "Only an approved club can be suspended." });
        }
        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment) VALUES ($1, $2, 'suspended', $3)`,
            [clubId, req.user!.id, comment]
        );
        await client.query("COMMIT");

        void notifyClubLeaders(clubId, {
            type: "club_review",
            title: "Club suspended",
            message: `"${clubResult.rows[0].name}" was suspended by DSW: ${comment}`,
            link: "/my-submissions"
        });

        return res.json({
            success: true,
            message: `"${clubResult.rows[0].name}" has been suspended.`,
            club: clubResult.rows[0]
        });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error("[Suspend Club Error]", error);
        return res.status(500).json({ success: false, message: "Could not suspend this club." });
    } finally {
        client.release();
    }
});

/**
 * POST /api/admin/clubs/:id/reactivate
 * suspended -> approved.
 */
router.post("/:id/reactivate", async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();
    try {
        const clubId = Number(req.params.id);
        const comment = cleanText(req.body?.comment) || "Reactivated by DSW";

        if (!Number.isInteger(clubId)) return res.status(400).json({ success: false, message: "Invalid club id" });

        await client.query("BEGIN");
        const clubResult = await client.query(
            `UPDATE clubs SET status = 'approved' WHERE id = $1 AND status = 'suspended' RETURNING id, name, status`,
            [clubId]
        );
        if (clubResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(409).json({ success: false, message: "Only a suspended club can be reactivated." });
        }
        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment) VALUES ($1, $2, 'reinstated', $3)`,
            [clubId, req.user!.id, comment]
        );
        await client.query("COMMIT");

        void notifyClubLeaders(clubId, {
            type: "club_review",
            title: "Club reactivated",
            message: `"${clubResult.rows[0].name}" was reactivated by DSW and is public again.`,
            link: "/manage-clubs"
        });

        return res.json({
            success: true,
            message: `"${clubResult.rows[0].name}" has been reactivated.`,
            club: clubResult.rows[0]
        });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error("[Reactivate Club Error]", error);
        return res.status(500).json({ success: false, message: "Could not reactivate this club." });
    } finally {
        client.release();
    }
});

/**
 * POST /api/admin/clubs/:id/assign-president
 * DSW directly assigns any registered student (by EduMail) as president of a club.
 */
router.post("/:id/assign-president", async (req: Request, res: Response): Promise<any> => {
    const clubId = Number(req.params.id);
    const email = (req.body?.email || "").toLowerCase().trim();
    const comment = cleanText(req.body?.comment);

    if (!Number.isInteger(clubId)) {
        return res.status(400).json({ success: false, message: "Invalid club id." });
    }
    if (!email) {
        return res.status(400).json({ success: false, message: "Student EduMail is required." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const clubRes = await client.query("SELECT id, name FROM clubs WHERE id = $1", [clubId]);
        if (clubRes.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ success: false, message: "Club not found." });
        }
        const club = clubRes.rows[0];

        const userRes = await client.query(
            "SELECT id, name, email, role FROM users WHERE email = $1",
            [email]
        );
        if (userRes.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ success: false, message: `No user found with EduMail ${email}.` });
        }
        const target = userRes.rows[0];
        if (target.role === "admin") {
            await client.query("ROLLBACK");
            return res.status(400).json({ success: false, message: "DSW/Admin accounts cannot be assigned as club president." });
        }

        // End current active leaderships
        await client.query(
            "UPDATE club_leaderships SET ended_at = NOW() WHERE club_id = $1 AND ended_at IS NULL",
            [clubId]
        );

        // Downgrade any active member currently marked 'president' to 'member'
        await client.query(
            "UPDATE club_members SET member_role = 'member' WHERE club_id = $1 AND left_at IS NULL AND member_role = 'president'",
            [clubId]
        );

        // Ensure target is an active member with member_role = 'president' BEFORE inserting club_leaderships (FK requirement)
        await client.query(
            `INSERT INTO club_members (club_id, user_id, member_role)
             VALUES ($1, $2, 'president')
             ON CONFLICT (club_id, user_id)
             DO UPDATE SET member_role = 'president', left_at = NULL`,
            [clubId, target.id]
        );

        // Insert new leadership
        await client.query(
            "INSERT INTO club_leaderships (club_id, user_id, started_at) VALUES ($1, $2, NOW())",
            [clubId, target.id]
        );

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'presidency_transferred', $3)`,
            [clubId, req.user!.id, `DSW assigned ${target.name} (${target.email}) as club president.${comment ? " " + comment : ""}`]
        );

        await client.query("COMMIT");

        void notify(target.id, {
            type: "president_handover",
            title: `Assigned as President: ${club.name}`,
            message: `DSW assigned you as the president of "${club.name}".`,
            link: `/clubs/${clubId}/dashboard`
        });

        return res.json({
            success: true,
            message: `${target.name} (${target.email}) is now the president of "${club.name}".`,
            president: { id: target.id, name: target.name, email: target.email }
        });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error("[Assign President Error]", error);
        return res.status(500).json({ success: false, message: "Could not assign club president." });
    } finally {
        client.release();
    }
});

export default router;
