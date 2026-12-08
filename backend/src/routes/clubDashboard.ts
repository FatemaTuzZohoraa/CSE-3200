import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate } from "../middleware/auth";
import {
    isClubAdmin, isPresidentOfClub, requireClubAdmin, CLUB_ADMIN_ROLES
} from "../middleware/clubAuth";
import { notify, notifyClubLeaders } from "../realtime";
import {
    DELETION_REQUEST_SQL,
    LINKED_STUDENTS_SQL,
    parseStudentIdentifiers,
    resolveStudents,
    syncAchievementStudents,
} from "../utils/achievementStudents";

const router = express.Router();

const cleanText = (v: any): string | null => {
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t.length === 0 ? null : t;
};
const isHttpUrl = (v: string): boolean => /^https?:\/\/\S+$/i.test(v);

/* ─── GET /api/clubs/my-memberships  (all clubs I am an active member of) ── */
router.get("/my-memberships", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const userId = req.user!.id;
        const result = await pool.query(
            `SELECT c.id, c.name, c.logo_url, c.status,
                    cm.member_role, cm.position, cm.joined_at,
                    (l.user_id IS NOT NULL) AS is_president
             FROM club_members cm
             JOIN clubs c ON c.id = cm.club_id
             LEFT JOIN club_leaderships l
               ON l.club_id = cm.club_id AND l.user_id = $1 AND l.ended_at IS NULL
             WHERE cm.user_id = $1 AND cm.left_at IS NULL AND c.status = 'approved'
             ORDER BY cm.joined_at DESC`,
            [userId]
        );
        return res.json({ success: true, memberships: result.rows });
    } catch (error) {
        console.error("[My Memberships Error]", error);
        return res.status(500).json({ success: false, message: "Could not load your memberships." });
    }
});

/* ─── GET /api/clubs/my-achievements  (all achievements linked to me) ────── */
router.get("/my-achievements", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const userId = req.user!.id;
        const result = await pool.query(
            `SELECT a.id, a.club_id, c.name AS club_name,
                    a.title, a.competition, a.rank_label, a.description,
                    to_char(a.achieved_on, 'YYYY-MM-DD') AS achieved_on,
                    a.level, a.proof_url, a.certificate_url,
                    a.status, a.rejection_reason,
                    to_char(a.submitted_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS submitted_at
             FROM achievements a
             JOIN clubs c ON c.id = a.club_id
             WHERE a.user_id = $1
                OR EXISTS (
                    SELECT 1 FROM achievement_students ast
                    WHERE ast.achievement_id = a.id AND ast.user_id = $1
                )
             ORDER BY a.achieved_on DESC, a.id DESC`,
            [userId]
        );
        return res.json({ success: true, achievements: result.rows });
    } catch (error) {
        console.error("[My Achievements Error]", error);
        return res.status(500).json({ success: false, message: "Could not load your achievements." });
    }
});

/* ─── GET /api/clubs/:id/dashboard ───────────────────────────────────────── */
router.get("/:id/dashboard", authenticate, requireClubAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const userId = req.user!.id;

        const [clubRow, membersRow, achievementsRow] = await Promise.all([
            pool.query(
                `SELECT c.id, c.name, c.description, c.category, c.status,
                        c.logo_url, c.advisor_name, c.advisor_email, c.advisor_department,
                        u.id AS president_id, u.name AS president_name
                 FROM clubs c
                 LEFT JOIN club_leaderships l ON l.club_id = c.id AND l.ended_at IS NULL
                 LEFT JOIN users u ON u.id = l.user_id
                 WHERE c.id = $1`,
                [clubId]
            ),
            pool.query(
                `SELECT cm.user_id, u.name, u.email,
                        cm.member_role, cm.position, cm.joined_at,
                        (l.user_id IS NOT NULL) AS is_president
                 FROM club_members cm
                 JOIN users u ON u.id = cm.user_id
                 LEFT JOIN club_leaderships l
                   ON l.club_id = cm.club_id AND l.user_id = cm.user_id AND l.ended_at IS NULL
                 WHERE cm.club_id = $1 AND cm.left_at IS NULL
                 ORDER BY is_president DESC, cm.member_role, u.name`,
                [clubId]
            ),
            pool.query(
                `SELECT a.id, a.title, a.competition, a.rank_label, a.description,
                        to_char(a.achieved_on, 'YYYY-MM-DD') AS achieved_on,
                        a.level, a.proof_url, a.certificate_url,
                        a.status, a.rejection_reason,
                        a.user_id, u.name AS member_name,
                        ${LINKED_STUDENTS_SQL},
                        ${DELETION_REQUEST_SQL},
                        to_char(a.submitted_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS submitted_at
                 FROM achievements a
                 LEFT JOIN users u ON u.id = a.user_id
                 WHERE a.club_id = $1
                 ORDER BY a.submitted_at DESC, a.id DESC`,
                [clubId]
            ),
        ]);

        if (clubRow.rows.length === 0) {
            return res.status(404).json({ success: false, message: "Club not found." });
        }

        const isPresident = await isPresidentOfClub(clubId, userId);

        return res.json({
            success: true,
            club: clubRow.rows[0],
            members: membersRow.rows,
            achievements: achievementsRow.rows,
            is_president: isPresident,
            is_club_admin: true,
        });
    } catch (error) {
        console.error("[Club Dashboard Error]", error);
        return res.status(500).json({ success: false, message: "Could not load club dashboard." });
    }
});

/* ─── POST /api/clubs/:id/dashboard/members  (add member by email/roll) ─── */
router.post("/:id/dashboard/members", authenticate, requireClubAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const isPresident = await isPresidentOfClub(clubId, req.user!.id);

        const email = cleanText(req.body?.email);
        if (!email) return res.status(400).json({ success: false, message: "Email is required." });

        const userRow = await pool.query(
            `SELECT id, name, email FROM users WHERE email = $1`, [email]
        );
        if (userRow.rows.length === 0) {
            return res.status(404).json({ success: false, message: "No user found with that email." });
        }
        const target = userRow.rows[0];

        // Only the president can assign admin/above roles
        const requestedRole = cleanText(req.body?.member_role) || "member";
        const allowedRoles = ["member", "executive", "treasurer", "general_secretary"];
        const presidentRoles = ["vice_president", "admin", "president", ...allowedRoles];
        const validRoles = isPresident ? presidentRoles : allowedRoles;
        if (!validRoles.includes(requestedRole)) {
            return res.status(403).json({ success: false, message: `You cannot assign the role "${requestedRole}".` });
        }
        if (requestedRole === "president") {
            return res.status(400).json({ success: false, message: "Use the presidency-transfer workflow to change the president." });
        }

        const position = cleanText(req.body?.position) || null;

        // Upsert — restore if previously left
        await pool.query(
            `INSERT INTO club_members (club_id, user_id, member_role, position, joined_at)
             VALUES ($1, $2, $3, $4, NOW())
             ON CONFLICT (club_id, user_id)
             DO UPDATE SET left_at = NULL, member_role = $3, position = $4, joined_at = NOW()`,
            [clubId, target.id, requestedRole, position]
        );

        void notify(target.id, {
            type: "membership_decision",
            title: "Added to club",
            message: `You have been added as a ${requestedRole} of this club.`,
            link: `/clubs/${clubId}`,
        });

        return res.status(201).json({ success: true, message: `${target.name} added as ${requestedRole}.`, user_id: target.id });
    } catch (error) {
        console.error("[Club Dashboard Add Member Error]", error);
        return res.status(500).json({ success: false, message: "Could not add member." });
    }
});

/* ─── PATCH /api/clubs/:id/dashboard/members/:userId ───────────────────── */
router.patch("/:id/dashboard/members/:userId", authenticate, requireClubAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const targetUserId = Number(req.params.userId);
        if (!Number.isInteger(targetUserId)) return res.status(400).json({ success: false, message: "Invalid user id." });

        const isPresident = await isPresidentOfClub(clubId, req.user!.id);
        if (await isPresidentOfClub(clubId, targetUserId)) {
            return res.status(400).json({ success: false, message: "The president's role cannot be changed here." });
        }

        const memberCheck = await pool.query(
            `SELECT member_role FROM club_members WHERE club_id = $1 AND user_id = $2 AND left_at IS NULL`,
            [clubId, targetUserId]
        );
        if (memberCheck.rows.length === 0) {
            return res.status(404).json({ success: false, message: "Member not found." });
        }

        const newRole = cleanText(req.body?.member_role) || memberCheck.rows[0].member_role;
        const position = cleanText(req.body?.position) !== undefined ? cleanText(req.body?.position) : undefined;

        const presidentOnlyRoles = ["admin", "vice_president"];
        if (presidentOnlyRoles.includes(newRole) && !isPresident) {
            return res.status(403).json({ success: false, message: "Only the president can grant that role." });
        }

        const validRoles = ["member", "executive", "treasurer", "general_secretary", "vice_president", "admin"];
        if (!validRoles.includes(newRole)) {
            return res.status(400).json({ success: false, message: "Invalid role." });
        }

        const updateFields: string[] = ["member_role = $3"];
        const values: any[] = [clubId, targetUserId, newRole];
        if (position !== undefined) {
            updateFields.push(`position = $${values.length + 1}`);
            values.push(position);
        }
        await pool.query(
            `UPDATE club_members SET ${updateFields.join(", ")} WHERE club_id = $1 AND user_id = $2`,
            values
        );

        return res.json({ success: true, message: "Member role updated." });
    } catch (error) {
        console.error("[Club Dashboard Update Member Error]", error);
        return res.status(500).json({ success: false, message: "Could not update member." });
    }
});

/* ─── DELETE /api/clubs/:id/dashboard/members/:userId ──────────────────── */
router.delete("/:id/dashboard/members/:userId", authenticate, requireClubAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        const targetUserId = Number(req.params.userId);
        if (!Number.isInteger(targetUserId)) return res.status(400).json({ success: false, message: "Invalid user id." });

        if (await isPresidentOfClub(clubId, targetUserId)) {
            return res.status(400).json({ success: false, message: "The president cannot be removed from club members." });
        }

        const isPresidentCaller = await isPresidentOfClub(clubId, req.user!.id);
        if (!isPresidentCaller) {
            const memberCheck = await pool.query(
                `SELECT member_role FROM club_members WHERE club_id = $1 AND user_id = $2 AND left_at IS NULL`,
                [clubId, targetUserId]
            );
            if (memberCheck.rows.length && CLUB_ADMIN_ROLES.includes(memberCheck.rows[0].member_role)) {
                return res.status(403).json({ success: false, message: "Only the president can remove an admin-level member." });
            }
        }

        await pool.query(
            `UPDATE club_members SET left_at = NOW() WHERE club_id = $1 AND user_id = $2`,
            [clubId, targetUserId]
        );

        void notify(targetUserId, {
            type: "membership_decision",
            title: "Removed from club",
            message: "You have been removed from the club.",
            link: `/clubs/${clubId}`,
        });

        return res.json({ success: true, message: "Member removed." });
    } catch (error) {
        console.error("[Club Dashboard Remove Member Error]", error);
        return res.status(500).json({ success: false, message: "Could not remove member." });
    }
});

/* ─── POST /api/clubs/:id/dashboard/achievements ───────────────────────── */
router.post("/:id/dashboard/achievements", authenticate, requireClubAdmin, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.params.id);

        const title = cleanText(req.body?.title);
        const description = cleanText(req.body?.description);
        const achievedOn = cleanText(req.body?.achieved_on);
        const proofUrl = cleanText(req.body?.proof_url);
        const competition = cleanText(req.body?.competition) || null;
        const rankLabel = cleanText(req.body?.rank_label) || null;
        const level = cleanText(req.body?.level) || "national";
        const optionalUserId = req.body?.user_id ? Number(req.body.user_id) : null;

        if (!title) return res.status(400).json({ success: false, message: "Title is required." });
        if (!description) return res.status(400).json({ success: false, message: "Description is required." });
        if (!achievedOn || isNaN(new Date(achievedOn).getTime())) {
            return res.status(400).json({ success: false, message: "A valid date is required." });
        }
        if (new Date(achievedOn).getTime() > Date.now() + 86400000) {
            return res.status(400).json({ success: false, message: "The date cannot be in the future." });
        }
        if (!proofUrl || !isHttpUrl(proofUrl)) {
            return res.status(400).json({ success: false, message: "A valid proof URL (http/https) is required." });
        }
        if (!["university", "national", "international"].includes(level)) {
            return res.status(400).json({ success: false, message: "Level must be university, national, or international." });
        }

        // If user_id supplied, verify they are an active member
        if (optionalUserId !== null) {
            const memberCheck = await pool.query(
                `SELECT 1 FROM club_members WHERE club_id = $1 AND user_id = $2 AND left_at IS NULL`,
                [clubId, optionalUserId]
            );
            if (memberCheck.rows.length === 0) {
                return res.status(400).json({ success: false, message: "The specified user is not an active member of this club." });
            }
        }

        const identifiers = parseStudentIdentifiers(req.body?.student_identifiers);
        const extraIds: number[] = Array.isArray(req.body?.user_ids)
            ? req.body.user_ids.map(Number).filter(Number.isInteger)
            : [];
        if (optionalUserId !== null) extraIds.push(optionalUserId);

        const { userIds, missing } = await resolveStudents(identifiers, extraIds);
        if (missing.length > 0) {
            return res.status(400).json({
                success: false,
                message: `No registered student found for: ${missing.join(", ")}`,
            });
        }

        const result = await pool.query(
            `INSERT INTO achievements
                (club_id, user_id, title, competition, rank_label, description,
                 achieved_on, level, proof_url, status, created_by, submitted_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10, NOW())
             RETURNING id`,
            [clubId, userIds[0] ?? null, title, competition, rankLabel, description,
             achievedOn, level, proofUrl, req.user!.id]
        );
        const id = Number(result.rows[0].id);
        await syncAchievementStudents(id, userIds);

        // Notify DSW admins
        const admins = await pool.query(`SELECT id FROM users WHERE role = 'admin'`);
        const adminIds = admins.rows.map((r: any) => r.id);
        for (const adminId of adminIds) {
            void notify(adminId, {
                type: "achievement_review",
                title: "New achievement submitted",
                message: `A new achievement "${title}" is awaiting your review.`,
                link: `/dsw/verifications`,
            });
        }

        return res.status(201).json({ success: true, message: "Achievement submitted for DSW review.", id });
    } catch (error) {
        console.error("[Club Dashboard Submit Achievement Error]", error);
        return res.status(500).json({ success: false, message: "Could not submit achievement." });
    }
});

/* ─── GET /api/clubs/mine-admin  (clubs where I am a club admin) ────────── */
router.get("/mine-admin", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const userId = req.user!.id;
        const result = await pool.query(
            `SELECT DISTINCT c.id, c.name, c.logo_url
             FROM clubs c
             WHERE c.status = 'approved'
               AND (
                 EXISTS (
                   SELECT 1 FROM club_leaderships l
                   WHERE l.club_id = c.id AND l.user_id = $1 AND l.ended_at IS NULL
                 )
                 OR EXISTS (
                   SELECT 1 FROM club_members m
                   WHERE m.club_id = c.id AND m.user_id = $1 AND m.left_at IS NULL
                     AND m.member_role = ANY($2::text[])
                 )
               )
             ORDER BY c.name`,
            [userId, ["admin", "vice_president", "general_secretary"]]
        );
        return res.json({ success: true, clubs: result.rows });
    } catch (error) {
        console.error("[Mine Admin Error]", error);
        return res.status(500).json({ success: false, message: "Could not load your clubs." });
    }
});

export default router;

