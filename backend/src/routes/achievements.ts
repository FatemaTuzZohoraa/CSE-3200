import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate } from "../middleware/auth";
import { isPresidentOfClub } from "../middleware/clubAuth";

const router = express.Router();

const LEVELS = ["university", "national", "international"];

const cleanText = (value: any): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
};

const isHttpUrl = (value: string): boolean => /^https?:\/\/\S+$/i.test(value);

/** Validate the body of POST / PATCH. Returns an error message, or the cleaned fields. */
const readFields = (body: any): { error: string } | { fields: any } => {
    const title = cleanText(body?.title);
    const competition = cleanText(body?.competition);
    const rankLabel = cleanText(body?.rank_label);
    const description = cleanText(body?.description);
    const level = cleanText(body?.level) || "national";
    const certificate = cleanText(body?.certificate_url);
    const achievedOn = cleanText(body?.achieved_on);

    if (!title || !competition || !rankLabel || !description) {
        return { error: "Title, competition, result and description are required." };
    }
    if (!LEVELS.includes(level)) return { error: `Level must be one of: ${LEVELS.join(", ")}` };
    if (!achievedOn || isNaN(new Date(achievedOn).getTime())) return { error: "A valid date is required." };
    if (new Date(achievedOn).getTime() > Date.now() + 86400000) return { error: "The date cannot be in the future." };
    if (certificate && !isHttpUrl(certificate)) return { error: "The certificate link must start with http:// or https://" };

    return { fields: { title, competition, rankLabel, description, level, certificate, achievedOn } };
};

const SELECT = `
    SELECT a.id, a.club_id, c.name AS club_name, a.title, a.competition, a.rank_label,
           a.description, to_char(a.achieved_on, 'YYYY-MM-DD') AS achieved_on, a.level, a.certificate_url
    FROM achievements a JOIN clubs c ON c.id = a.club_id`;

/** GET /api/achievements?club_id=  (public) */
router.get("/", async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = req.query.club_id ? Number(req.query.club_id) : null;
        if (clubId !== null && !Number.isInteger(clubId)) {
            return res.status(400).json({ success: false, message: "Invalid club id" });
        }

        const result = await pool.query(
            `${SELECT} WHERE c.status = 'approved' AND a.status = 'verified'
             AND ($1::bigint IS NULL OR a.club_id = $1)
             ORDER BY a.achieved_on DESC, a.id DESC`,
            [clubId]
        );
        return res.json({ success: true, achievements: result.rows });
    } catch (error) {
        console.error("[Achievements List Error]", error);
        return res.status(500).json({ success: false, message: "Could not load achievements." });
    }
});

/** POST /api/achievements  (president of body.club_id) */
router.post("/", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubId = Number(req.body?.club_id);
        if (!Number.isInteger(clubId)) return res.status(400).json({ success: false, message: "Choose a club." });
        if (!(await isPresidentOfClub(clubId, req.user!.id))) {
            return res.status(403).json({ success: false, message: "Only the president of this club can add achievements." });
        }

        const parsed = readFields(req.body);
        if ("error" in parsed) return res.status(400).json({ success: false, message: parsed.error });
        const f = parsed.fields;

        const result = await pool.query(
            `INSERT INTO achievements (club_id, title, competition, rank_label, description, achieved_on, level, certificate_url, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
            [clubId, f.title, f.competition, f.rankLabel, f.description, f.achievedOn, f.level, f.certificate, req.user!.id]
        );
        const created = await pool.query(`${SELECT} WHERE a.id = $1`, [result.rows[0].id]);
        return res.status(201).json({ success: true, message: "Achievement added.", achievement: created.rows[0] });
    } catch (error) {
        console.error("[Achievement Create Error]", error);
        return res.status(500).json({ success: false, message: "Could not add the achievement." });
    }
});

/** Load an achievement and check the caller presides over its club. Returns the row or sends the error. */
const loadOwned = async (req: Request, res: Response): Promise<any | null> => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
        res.status(400).json({ success: false, message: "Invalid id" });
        return null;
    }
    const found = await pool.query("SELECT id, club_id FROM achievements WHERE id = $1", [id]);
    if (found.rows.length === 0) {
        res.status(404).json({ success: false, message: "Achievement not found" });
        return null;
    }
    if (!(await isPresidentOfClub(found.rows[0].club_id, req.user!.id))) {
        res.status(403).json({ success: false, message: "Only the president of this club can change this achievement." });
        return null;
    }
    return found.rows[0];
};

/** PATCH /api/achievements/:id */
router.patch("/:id", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const owned = await loadOwned(req, res);
        if (!owned) return;

        const parsed = readFields(req.body);
        if ("error" in parsed) return res.status(400).json({ success: false, message: parsed.error });
        const f = parsed.fields;

        await pool.query(
            `UPDATE achievements SET title = $1, competition = $2, rank_label = $3, description = $4,
                    achieved_on = $5, level = $6, certificate_url = $7 WHERE id = $8`,
            [f.title, f.competition, f.rankLabel, f.description, f.achievedOn, f.level, f.certificate, owned.id]
        );
        const updated = await pool.query(`${SELECT} WHERE a.id = $1`, [owned.id]);
        return res.json({ success: true, message: "Achievement updated.", achievement: updated.rows[0] });
    } catch (error) {
        console.error("[Achievement Update Error]", error);
        return res.status(500).json({ success: false, message: "Could not update the achievement." });
    }
});

/** DELETE /api/achievements/:id */
router.delete("/:id", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const owned = await loadOwned(req, res);
        if (!owned) return;

        await pool.query("DELETE FROM achievements WHERE id = $1", [owned.id]);
        return res.json({ success: true, message: "Achievement deleted." });
    } catch (error) {
        console.error("[Achievement Delete Error]", error);
        return res.status(500).json({ success: false, message: "Could not delete the achievement." });
    }
});

export default router;
