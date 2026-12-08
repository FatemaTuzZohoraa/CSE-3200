import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate } from "../middleware/auth";
import { requireClubPresident } from "../middleware/clubAuth";
import { logoUploadMiddleware, saveLogo, discardUpload, removeLogo } from "../storage/logoStorage";
import { notifyMany } from "../realtime";

const router = express.Router();

// Simple shape check for the advisor email. Only checked when the field is sent.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Turns any string field into either a clean trimmed string, or null when the
 * caller sent nothing useful. This is how we reject whitespace-only input.
 */
const cleanText = (value: any): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
};

/**
 * POST /api/clubs
 * Creates a club for the logged-in user.
 *
 * The request is multipart/form-data: the text fields (name, description, ...)
 * plus an OPTIONAL image file in the field "logo". A plain JSON request without
 * a logo still works too.
 *
 * Order matters: authenticate runs BEFORE the upload middleware, so a logged-out
 * visitor can never write a file to the server.
 *
 * The creator, the president and the status are decided here on the server,
 * never by the frontend. The logo path also comes only from the uploaded file,
 * never from a text field, so nobody can store an arbitrary URL.
 */
router.post("/", authenticate, logoUploadMiddleware, async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();

    // Declared out here so the catch block can delete the saved file again if
    // the database write fails.
    let logoUrl: string | null = null;

    try {
        const { name, description, category, advisor_name, advisor_email, advisor_department } = req.body;

        // 1. Validation
        const errors: string[] = [];

        const clubName = cleanText(name);
        const clubDescription = cleanText(description);
        const clubCategory = cleanText(category);
        const advisorName = cleanText(advisor_name);
        const advisorEmail = cleanText(advisor_email);
        const advisorDepartment = cleanText(advisor_department);

        if (!clubName) errors.push("Club name is required");
        if (!clubDescription) errors.push("Club description is required");
        if (!clubCategory) errors.push("Club category is required");
        if (!advisorName) errors.push("Advisor name is required");

        // advisor_email is optional, but must look valid if present
        if (advisorEmail && !EMAIL_REGEX.test(advisorEmail)) {
            errors.push("Advisor email is not a valid email address");
        }

        if (errors.length > 0) {
            // multer already saved the file, so remove it again
            await discardUpload(req.file);

            return res.status(400).json({
                success: false,
                message: errors[0],
                errors
            });
        }

        // 2. Logo (optional). saveLogo checks the file's real content, then uploads it.
        if (req.file) {
            try {
                logoUrl = await saveLogo(req.file);
            } catch (logoError: any) {
                if (logoError?.message === "INVALID_LOGO_CONTENT") {
                    return res.status(400).json({
                        success: false,
                        message: "The logo must be a real PNG, JPG or WEBP image"
                    });
                }

                // Not the user's fault: Cloudinary unreachable or credentials wrong
                console.error("[Logo Upload Error]", logoError);
                return res.status(502).json({
                    success: false,
                    message: "Could not upload the logo right now. Please try again, or submit the club without a logo."
                });
            }
        }

        // 3. Open the transaction. Everything below either all lands, or none does.
        await client.query("BEGIN");

        // 4a. Create the club. status defaults to 'pending' in the database,
        //     and we never read status from the body.
        const clubResult = await client.query(
            `INSERT INTO clubs (name, description, category, logo_url,
                                advisor_name, advisor_email, advisor_department)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id, name, description, category, logo_url, advisor_name,
                       advisor_email, advisor_department, status, created_at`,
            [clubName, clubDescription, clubCategory, logoUrl, advisorName, advisorEmail, advisorDepartment]
        );

        const club = clubResult.rows[0];
        const creatorId = req.user!.id;

        // 4b. The creator joins the club. club_leaderships has a foreign key to
        //     club_members, so this must happen first.
        await client.query(
            `INSERT INTO club_members (club_id, user_id)
             VALUES ($1, $2)`,
            [club.id, creatorId]
        );

        // 4c. The creator becomes the president. ended_at stays NULL, which is
        //     how the database marks the one current president per club.
        await client.query(
            `INSERT INTO club_leaderships (club_id, user_id)
             VALUES ($1, $2)`,
            [club.id, creatorId]
        );

        // 4d. Write the audit row. Old history is never edited, only appended.
        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'submitted', $3)`,
            [club.id, creatorId, `Submitted by ${req.user!.name} for DSW/Admin review`]
        );

        // 5. All four writes succeeded, so commit.
        await client.query("COMMIT");

        return res.status(201).json({
            success: true,
            message: "Your club has been submitted for admin/DSW review. It will appear in the public club list once approved.",
            club: {
                ...club,
                your_role: "president"
            }
        });

    } catch (error: any) {
        // Anything that failed above must not leave half a club behind, and the
        // uploaded file must not stay behind as an orphan either.
        await client.query("ROLLBACK");
        await removeLogo(logoUrl);

        // 23505 = unique_violation. clubs.name is UNIQUE, so this is a duplicate.
        if (error?.code === "23505") {
            return res.status(409).json({
                success: false,
                message: "A club with this name already exists. Please choose a different name."
            });
        }

        console.error("[Create Club Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not create the club right now. Please try again."
        });

    } finally {
        // Always give the connection back to the pool.
        client.release();
    }
});

/**
 * GET /api/clubs/stats
 * Public summary counters for the hero banner.
 */
router.get("/stats", async (_req: Request, res: Response): Promise<any> => {
    try {
        const result = await pool.query(
            `SELECT (SELECT COUNT(*)::int FROM clubs WHERE status = 'approved') AS clubs,
                    (SELECT COUNT(*)::int FROM club_members WHERE left_at IS NULL) AS members,
                    (SELECT COUNT(*)::int FROM events WHERE status <> 'cancelled') AS events,
                    (SELECT COUNT(*)::int FROM achievements) AS achievements`
        );
        return res.json({ success: true, stats: result.rows[0] });
    } catch (error) {
        console.error("[Club Stats Error]", error);
        return res.status(500).json({ success: false, message: "Could not load stats." });
    }
});

/**
 * GET /api/clubs
 * Public listing. Shows approved clubs only.
 *
 * Note: this route is declared before /:id so "mine" is not read as an id.
 */
router.get("/", async (req: Request, res: Response): Promise<any> => {
    try {
        // Optional ?category= filter, and optional ?search= text match.
        const category = cleanText(req.query.category);
        const search = cleanText(req.query.search);

        const conditions: string[] = ["c.status = 'approved'"];
        const values: any[] = [];

        if (category) {
            values.push(category);
            conditions.push(`c.category = $${values.length}`);
        }

        if (search) {
            values.push(`%${search}%`);
            conditions.push(`(c.name ILIKE $${values.length} OR c.description ILIKE $${values.length})`);
        }

        const result = await pool.query(
            `SELECT c.id, c.name, c.description, c.category, c.logo_url,
                    c.advisor_name, c.advisor_email, c.advisor_department, c.created_at,
                    (SELECT COUNT(*)::int FROM club_members m
                      WHERE m.club_id = c.id AND m.left_at IS NULL) AS members_count,
                    (SELECT COUNT(*)::int FROM achievements a
                      WHERE a.club_id = c.id AND a.status = 'verified') AS achievements_count,
                    (SELECT COUNT(*)::int FROM events e
                      JOIN event_clubs ec ON ec.event_id = e.id
                      WHERE ec.club_id = c.id AND e.status = 'published' AND e.end_at >= NOW()) AS upcoming_events_count,
                    (SELECT u.name FROM club_leaderships l
                      JOIN users u ON u.id = l.user_id
                      WHERE l.club_id = c.id AND l.ended_at IS NULL LIMIT 1) AS president_name
             FROM clubs c
             WHERE ${conditions.join(" AND ")}
             ORDER BY achievements_count DESC, members_count DESC, c.name ASC`,
            values
        );

        return res.json({
            success: true,
            message: `${result.rows.length} approved club(s) found`,
            clubs: result.rows
        });

    } catch (error) {
        console.error("[List Clubs Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not load clubs. Please try again."
        });
    }
});

/**
 * GET /api/clubs/mine
 * The logged-in user's own club submissions AND clubs where they are the current president.
 */
router.get("/mine", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const result = await pool.query(
            `SELECT c.id, c.name, c.description, c.category, c.logo_url,
                    c.advisor_name, c.advisor_email, c.advisor_department,
                    c.status, c.created_at,
                    (SELECT h.comment FROM club_status_history h
                      WHERE h.club_id = c.id AND h.action = 'rejected'
                      ORDER BY h.created_at DESC LIMIT 1) AS rejection_reason,
                    -- non-null only when this user is the club's current president
                    (SELECT l.user_id FROM club_leaderships l
                      WHERE l.club_id = c.id AND l.ended_at IS NULL) AS current_president_id,
                    (SELECT json_build_object('id', dr.id, 'reason', dr.reason, 'status', dr.status, 'created_at', dr.created_at)
                      FROM club_deletion_requests dr
                      WHERE dr.club_id = c.id AND dr.status = 'pending'
                      LIMIT 1) AS pending_deletion
             FROM clubs c
             JOIN club_members m ON m.club_id = c.id AND m.user_id = $1
             WHERE EXISTS (
                 SELECT 1 FROM club_status_history h
                 WHERE h.club_id = c.id
                   AND h.acted_by = $1
                   AND h.action IN ('submitted', 'resubmitted')
             )
             OR EXISTS (
                 SELECT 1 FROM club_leaderships l
                 WHERE l.club_id = c.id AND l.user_id = $1 AND l.ended_at IS NULL
             )
             ORDER BY c.created_at DESC`,
            [req.user!.id]
        );

        const currentUserId = req.user!.id;

        // Compare as numbers because BIGINT comes back from pg as a string.
        const clubs = result.rows.map((row: any) => ({
            ...row,
            is_president: row.current_president_id !== null && Number(row.current_president_id) === Number(currentUserId)
        }));

        return res.json({
            success: true,
            message: `${clubs.length} club submission(s) found`,
            clubs
        });

    } catch (error) {
        console.error("[My Clubs Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not load your club submissions. Please try again."
        });
    }
});

/**
 * GET /api/clubs/joined
 * Approved clubs the logged-in user joined as a regular member.
 *
 * This is the mirror image of /mine: clubs the user submitted are excluded here
 * because those already have their own page. "is_member" lets the frontend show
 * a Leave button without a second round trip.
 */
router.get("/joined", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const result = await pool.query(
            `SELECT c.id, c.name, c.description, c.category, c.logo_url,
                    c.advisor_name, c.advisor_department, c.status, m.joined_at,
                    TRUE AS is_member,
                    (SELECT COUNT(*) FROM club_members cm
                      WHERE cm.club_id = c.id AND cm.left_at IS NULL) AS members_count,
                    -- non-null only when this user is the club's current president
                    (SELECT l.user_id FROM club_leaderships l
                      WHERE l.club_id = c.id AND l.ended_at IS NULL) AS current_president_id
             FROM clubs c
             JOIN club_members m ON m.club_id = c.id AND m.user_id = $1 AND m.left_at IS NULL
             WHERE c.status = 'approved'
               AND NOT EXISTS (
                   SELECT 1 FROM club_status_history h
                   WHERE h.club_id = c.id
                     AND h.acted_by = $1
                     AND h.action IN ('submitted', 'resubmitted')
               )
             ORDER BY m.joined_at DESC`,
            [req.user!.id]
        );

        const currentUserId = req.user!.id;

        const clubs = result.rows.map((row: any) => ({
            ...row,
            is_president: row.current_president_id !== null && Number(row.current_president_id) === Number(currentUserId)
        }));

        return res.json({
            success: true,
            message: `${clubs.length} joined club(s) found`,
            clubs
        });

    } catch (error) {
        console.error("[Joined Clubs Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not load your club memberships. Please try again."
        });
    }
});

/**
 * POST /api/clubs/:id/join
 * Instant joining was replaced by the application flow (routes/memberships.ts:
 * POST /api/clubs/:id/applications). This endpoint stays only so old frontend
 * code gets a clear message instead of a mysterious 404.
 *
 * It must NEVER write to club_members: membership is created only when a club
 * president approves an application.
 */
router.post("/:id/join", authenticate, (req: Request, res: Response): any => {
    return res.status(410).json({
        success: false,
        message: "Joining a club now needs an application. Use the Apply button on the club page."
    });
});

/**
 * POST /api/clubs/:id/leave
 * A member leaves a club. The row stays in club_members with left_at filled in,
 * which is how the schema models a past membership.
 */
router.post("/:id/leave", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);

        if (!Number.isInteger(clubId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid club id"
            });
        }

        const userId = req.user!.id;

        const clubResult = await pool.query(
            "SELECT id, name FROM clubs WHERE id = $1",
            [clubId]
        );

        if (clubResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Club not found"
            });
        }

        const club = clubResult.rows[0];

        // A president has to hand the role over first, otherwise the club would be
        // left with no current leader row.
        const leadershipResult = await pool.query(
            "SELECT 1 FROM club_leaderships WHERE club_id = $1 AND user_id = $2 AND ended_at IS NULL",
            [clubId, userId]
        );

        if (leadershipResult.rows.length > 0) {
            return res.status(409).json({
                success: false,
                message: `You are the current president of "${club.name}". Transfer the presidency before leaving.`
            });
        }

        const membershipResult = await pool.query(
            `UPDATE club_members
             SET left_at = NOW()
             WHERE club_id = $1 AND user_id = $2 AND left_at IS NULL`,
            [clubId, userId]
        );

        if (membershipResult.rowCount === 0) {
            return res.status(400).json({
                success: false,
                message: `You are not a member of "${club.name}".`
            });
        }

        return res.json({
            success: true,
            message: `You have left "${club.name}".`
        });

    } catch (error) {
        console.error("[Leave Club Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not leave this club right now. Please try again."
        });
    }
});

/**
 * GET /api/clubs/:id
 * Public details for one club. Only approved clubs are visible here.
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

        const result = await pool.query(
            `SELECT c.id, c.name, c.description, c.category, c.logo_url,
                    c.advisor_name, c.advisor_email, c.advisor_department, c.status, c.created_at,
                    (SELECT COUNT(*)::int FROM club_members m
                      WHERE m.club_id = c.id AND m.left_at IS NULL) AS members_count,
                    (SELECT COUNT(*)::int FROM events e
                      JOIN event_clubs ec ON ec.event_id = e.id
                      WHERE ec.club_id = c.id AND e.status = 'published' AND e.end_at >= NOW()) AS upcoming_events_count,
                    (SELECT u.name FROM club_leaderships l
                      JOIN users u ON u.id = l.user_id
                      WHERE l.club_id = c.id AND l.ended_at IS NULL LIMIT 1) AS president_name
             FROM clubs c
             WHERE c.id = $1 AND c.status = 'approved'`,
            [clubId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Club not found"
            });
        }

        return res.json({
            success: true,
            message: "Club found",
            club: result.rows[0]
        });

    } catch (error) {
        console.error("[Club Detail Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not load this club. Please try again."
        });
    }
});

/**
 * PATCH /api/clubs/:id
 * Allows the current president of a club to update its profile and/or upload a new logo.
 */
router.patch("/:id", authenticate, requireClubPresident, logoUploadMiddleware, async (req: Request, res: Response): Promise<any> => {
    let newLogoUrl: string | null = null;

    try {
        const clubId = Number(req.params.id);
        const existing = await pool.query("SELECT * FROM clubs WHERE id = $1", [clubId]);
        if (existing.rows.length === 0) {
            await discardUpload(req.file);
            return res.status(404).json({ success: false, message: "Club not found." });
        }

        const curr = existing.rows[0];
        const clubName = cleanText(req.body?.name) ?? curr.name;
        const clubDescription = cleanText(req.body?.description) ?? curr.description;
        const clubCategory = cleanText(req.body?.category) ?? curr.category;
        const advisorName = cleanText(req.body?.advisor_name) ?? curr.advisor_name;
        const advisorEmail = req.body?.advisor_email !== undefined ? cleanText(req.body.advisor_email) : curr.advisor_email;
        const advisorDepartment = req.body?.advisor_department !== undefined ? cleanText(req.body.advisor_department) : curr.advisor_department;

        if (advisorEmail && !EMAIL_REGEX.test(advisorEmail)) {
            await discardUpload(req.file);
            return res.status(400).json({ success: false, message: "Advisor email is not a valid email address." });
        }

        let logoUrl = curr.logo_url;
        if (req.file) {
            try {
                newLogoUrl = await saveLogo(req.file);
                logoUrl = newLogoUrl;
            } catch (logoError: any) {
                if (logoError?.message === "INVALID_LOGO_CONTENT") {
                    return res.status(400).json({ success: false, message: "The logo must be a real PNG, JPG or WEBP image." });
                }
                console.error("[Club Update Logo Error]", logoError);
                return res.status(502).json({ success: false, message: "Could not upload the logo right now." });
            }
        }

        const updated = await pool.query(
            `UPDATE clubs
             SET name = $1, description = $2, category = $3, logo_url = $4,
                 advisor_name = $5, advisor_email = $6, advisor_department = $7
             WHERE id = $8
             RETURNING id, name, description, category, logo_url, advisor_name, advisor_email, advisor_department, status, created_at`,
            [clubName, clubDescription, clubCategory, logoUrl, advisorName, advisorEmail, advisorDepartment, clubId]
        );

        if (newLogoUrl && curr.logo_url && curr.logo_url !== newLogoUrl) {
            void removeLogo(curr.logo_url);
        }
        newLogoUrl = null;

        return res.json({
            success: true,
            message: "Club profile updated successfully.",
            club: updated.rows[0]
        });
    } catch (error: any) {
        await removeLogo(newLogoUrl);
        if (error?.code === "23505") {
            return res.status(409).json({ success: false, message: "A club with this name already exists." });
        }
        console.error("[Update Club Error]", error);
        return res.status(500).json({ success: false, message: "Could not update club profile." });
    }
});

/**
 * POST /api/clubs/:id/resubmit
 * Allows the president of a REJECTED club submission to update details and resubmit to DSW.
 */
router.post("/:id/resubmit", authenticate, requireClubPresident, logoUploadMiddleware, async (req: Request, res: Response): Promise<any> => {
    const client = await pool.connect();
    let newLogoUrl: string | null = null;

    try {
        const clubId = Number(req.params.id);
        await client.query("BEGIN");

        const existing = await client.query("SELECT * FROM clubs WHERE id = $1 FOR UPDATE", [clubId]);
        if (existing.rows.length === 0) {
            await client.query("ROLLBACK");
            await discardUpload(req.file);
            return res.status(404).json({ success: false, message: "Club not found." });
        }

        const curr = existing.rows[0];
        if (curr.status !== "rejected") {
            await client.query("ROLLBACK");
            await discardUpload(req.file);
            return res.status(409).json({ success: false, message: "Only a rejected club submission can be resubmitted." });
        }

        const clubName = cleanText(req.body?.name) ?? curr.name;
        const clubDescription = cleanText(req.body?.description) ?? curr.description;
        const clubCategory = cleanText(req.body?.category) ?? curr.category;
        const advisorName = cleanText(req.body?.advisor_name) ?? curr.advisor_name;
        const advisorEmail = req.body?.advisor_email !== undefined ? cleanText(req.body.advisor_email) : curr.advisor_email;
        const advisorDepartment = req.body?.advisor_department !== undefined ? cleanText(req.body.advisor_department) : curr.advisor_department;

        if (advisorEmail && !EMAIL_REGEX.test(advisorEmail)) {
            await client.query("ROLLBACK");
            await discardUpload(req.file);
            return res.status(400).json({ success: false, message: "Advisor email is not a valid email address." });
        }

        let logoUrl = curr.logo_url;
        if (req.file) {
            newLogoUrl = await saveLogo(req.file);
            logoUrl = newLogoUrl;
        }

        const updated = await client.query(
            `UPDATE clubs
             SET name = $1, description = $2, category = $3, logo_url = $4,
                 advisor_name = $5, advisor_email = $6, advisor_department = $7,
                 status = 'pending'
             WHERE id = $8
             RETURNING id, name, description, category, logo_url, advisor_name, advisor_email, advisor_department, status, created_at`,
            [clubName, clubDescription, clubCategory, logoUrl, advisorName, advisorEmail, advisorDepartment, clubId]
        );

        await client.query(
            `INSERT INTO club_status_history (club_id, acted_by, action, comment)
             VALUES ($1, $2, 'resubmitted', $3)`,
            [clubId, req.user!.id, `Resubmitted by ${req.user!.name} for DSW review`]
        );

        await client.query("COMMIT");

        if (newLogoUrl && curr.logo_url && curr.logo_url !== newLogoUrl) {
            void removeLogo(curr.logo_url);
        }
        newLogoUrl = null;

        // Notify admins
        const admins = await pool.query("SELECT id FROM users WHERE role = 'admin'");
        void notifyMany(
            admins.rows.map((r: any) => r.id),
            {
                type: "club_review",
                title: `Club Resubmitted: ${clubName}`,
                message: `${req.user!.name} updated and resubmitted "${clubName}" for DSW review.`,
                link: "/admin/review"
            }
        );

        return res.json({
            success: true,
            message: `"${clubName}" has been resubmitted for DSW review.`,
            club: updated.rows[0]
        });
    } catch (error: any) {
        await client.query("ROLLBACK");
        await removeLogo(newLogoUrl);
        if (error?.code === "23505") {
            return res.status(409).json({ success: false, message: "A club with this name already exists." });
        }
        console.error("[Resubmit Club Error]", error);
        return res.status(500).json({ success: false, message: "Could not resubmit club." });
    } finally {
        client.release();
    }
});

export default router;