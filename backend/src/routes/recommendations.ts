import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate } from "../middleware/auth";

const router = express.Router();

/**
 * GET /api/recommendations/events
 *
 * A transparent, content-based recommender (no external AI service needed).
 * For every upcoming event the student could still register for, score:
 *   +5  hosted by a club the student is a member of
 *   +2  for each past event of the same club the student registered for (max +6)
 *   +1  the student's own favourite club type (category) matches the event's club
 *   +0..2 popularity (more confirmed registrations, log scaled)
 *   +1  free event (no payment friction)
 * and return the top 6 with a plain-language reason, so a student can see why.
 */
router.get("/events", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const userId = req.user!.id;

        const candidates = await pool.query(
            `SELECT e.id, e.title, e.venue, e.start_at, e.fee::float8 AS fee, e.image_url,
                    c.id AS club_id, c.name AS club_name, c.category,
                    (SELECT COUNT(*)::int FROM event_registrations r
                      WHERE r.event_id = e.id AND r.status IN ('registered', 'attended')) AS confirmed,
                    EXISTS (SELECT 1 FROM club_members m
                             WHERE m.club_id = c.id AND m.user_id = $1 AND m.left_at IS NULL) AS is_member,
                    (SELECT COUNT(*)::int FROM event_registrations pr
                       JOIN event_clubs pec ON pec.event_id = pr.event_id AND pec.club_id = c.id
                      WHERE pr.user_id = $1 AND pr.status <> 'cancelled' AND pr.event_id <> e.id) AS past_same_club
             FROM events e
             JOIN event_clubs ec ON ec.event_id = e.id AND ec.is_primary
             JOIN clubs c ON c.id = ec.club_id
             WHERE e.status = 'published'
               AND e.start_at > NOW()
               AND (e.registration_deadline IS NULL OR e.registration_deadline > NOW())
               AND (e.capacity IS NULL OR e.capacity > (SELECT COUNT(*) FROM event_registrations r2
                      WHERE r2.event_id = e.id AND r2.status IN ('pending_payment', 'registered', 'attended')))
               AND NOT EXISTS (SELECT 1 FROM event_registrations me
                                WHERE me.event_id = e.id AND me.user_id = $1 AND me.status <> 'cancelled')
               AND (e.audience = 'all_students' OR EXISTS (
                     SELECT 1 FROM club_members mm WHERE mm.club_id = c.id AND mm.user_id = $1 AND mm.left_at IS NULL))`,
            [userId]
        );

        // Categories of clubs the student has joined or attended events of
        const liked = await pool.query(
            `SELECT c.category, COUNT(*)::int AS n FROM (
                 SELECT club_id FROM club_members WHERE user_id = $1 AND left_at IS NULL
                 UNION ALL
                 SELECT ec.club_id FROM event_registrations r
                   JOIN event_clubs ec ON ec.event_id = r.event_id AND ec.is_primary
                  WHERE r.user_id = $1 AND r.status IN ('registered', 'attended')
             ) x JOIN clubs c ON c.id = x.club_id GROUP BY c.category`,
            [userId]
        );
        const likedCategories = new Set(liked.rows.map((r) => r.category));

        const scored = candidates.rows.map((e) => {
            let score = 0;
            const reasons: string[] = [];

            if (e.is_member) {
                score += 5;
                reasons.push(`You are a member of ${e.club_name}`);
            }
            if (e.past_same_club > 0) {
                score += Math.min(e.past_same_club * 2, 6);
                reasons.push(`You joined ${e.past_same_club} earlier event${e.past_same_club > 1 ? "s" : ""} by ${e.club_name}`);
            }
            if (likedCategories.has(e.category)) {
                score += 1;
                if (reasons.length === 0) reasons.push(`Matches your interest in ${e.category} clubs`);
            }
            const popularity = Math.min(2, Math.log10(1 + e.confirmed));
            score += popularity;
            if (e.confirmed >= 10 && reasons.length === 0) reasons.push(`Popular: ${e.confirmed} students are going`);
            if (e.fee === 0) score += 1;
            if (reasons.length === 0) reasons.push("Happening soon on campus");

            return { ...e, score: Math.round(score * 10) / 10, reason: reasons[0] };
        });

        scored.sort((a, b) => b.score - a.score || new Date(a.start_at).getTime() - new Date(b.start_at).getTime());

        return res.json({ success: true, events: scored.slice(0, 6) });
    } catch (error) {
        console.error("[Recommendations Error]", error);
        return res.status(500).json({ success: false, message: "Could not load recommendations." });
    }
});

/**
 * GET /api/recommendations/participation-analytics
 *
 * Computes AI-driven student participation insights:
 *  - Total clubs joined
 *  - Events attended vs registered (Consistency score)
 *  - Primary interest categories
 *  - AI Student Persona (e.g., "Tech Innovator", "Campus Catalyst", "Emerging Leader")
 *  - Smart extracurricular growth advice
 */
router.get("/participation-analytics", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const userId = req.user!.id;

        const [clubsData, eventsData, categoryData] = await Promise.all([
            pool.query(
                `SELECT c.id, c.name, c.category, m.joined_at
                 FROM club_members m
                 JOIN clubs c ON c.id = m.club_id
                 WHERE m.user_id = $1 AND m.left_at IS NULL`,
                [userId]
            ),
            pool.query(
                `SELECT r.id, r.status, r.registered_at, r.attended_at, e.title, e.start_at, c.category
                 FROM event_registrations r
                 JOIN events e ON e.id = r.event_id
                 JOIN event_clubs ec ON ec.event_id = e.id AND ec.is_primary
                 JOIN clubs c ON c.id = ec.club_id
                 WHERE r.user_id = $1 AND r.status <> 'cancelled'`,
                [userId]
            ),
            pool.query(
                `SELECT c.category, COUNT(*)::int as count
                 FROM (
                     SELECT club_id FROM club_members WHERE user_id = $1 AND left_at IS NULL
                     UNION ALL
                     SELECT ec.club_id FROM event_registrations r
                     JOIN event_clubs ec ON ec.event_id = r.event_id AND ec.is_primary
                     WHERE r.user_id = $1 AND r.status IN ('registered', 'attended')
                 ) x
                 JOIN clubs c ON c.id = x.club_id
                 GROUP BY c.category
                 ORDER BY count DESC LIMIT 3`,
                [userId]
            )
        ]);

        const clubsJoined = clubsData.rows;
        const registrations = eventsData.rows;
        const attended = registrations.filter((r) => r.status === "attended");
        const consistencyRate =
            registrations.length === 0 ? 100 : Math.round((attended.length / registrations.length) * 100);

        const topCategory = categoryData.rows[0]?.category || "General";

        // Determine AI Persona
        let persona = "Aspiring Explorer";
        let personaDesc = "Beginning your campus journey. Explore RUET technical, cultural, and career clubs to find your passion.";
        let badgeColor = "from-amber-600 to-orange-600";

        if (attended.length >= 5 || clubsJoined.length >= 3) {
            if (topCategory === "Technology" || topCategory === "Robotics") {
                persona = "Tech Catalyst";
                personaDesc = "Demonstrating exceptional engineering curiosity and hands-on technical workshop presence.";
                badgeColor = "from-blue-600 to-cyan-600";
            } else if (topCategory === "Cultural") {
                persona = "Cultural Maestro";
                personaDesc = "Enriching RUET's performing arts and literary traditions through active society engagement.";
                badgeColor = "from-rose-600 to-pink-600";
            } else {
                persona = "Campus Leader";
                personaDesc = "Broad extracurricular involvement with strong leadership and community participation.";
                badgeColor = "from-emerald-600 to-teal-600";
            }
        } else if (registrations.length >= 2) {
            persona = "Active Scholar";
            personaDesc = "Regularly participating in campus seminars and expanding cross-disciplinary skills.";
            badgeColor = "from-amber-600 to-amber-800";
        }

        // Generate tailored AI recommendations
        const suggestions: string[] = [];
        if (consistencyRate < 60 && registrations.length > 2) {
            suggestions.push("Focus on attending events you register for to boost your certificate eligibility.");
        }
        if (clubsJoined.length === 0) {
            suggestions.push("Join at least one registered club to unlock members-only competitions and project teams.");
        } else if (clubsJoined.length === 1) {
            suggestions.push(`Great job joining ${clubsJoined[0].name}! Consider branching into another discipline (e.g. Science or Career clubs).`);
        } else {
            suggestions.push("Excellent club diversity! Look out for executive committee openings and leadership roles.");
        }

        if (attended.length >= 3) {
            suggestions.push("You are on track for high extracurricular honors upon graduation.");
        }

        return res.json({
            success: true,
            analytics: {
                studentName: req.user!.name,
                clubsCount: clubsJoined.length,
                eventsRegistered: registrations.length,
                eventsAttended: attended.length,
                consistencyRate,
                topCategory,
                persona,
                personaDesc,
                badgeColor,
                suggestions
            }
        });
    } catch (error) {
        console.error("[Participation Analytics Error]", error);
        return res.status(500).json({ success: false, message: "Could not compute participation analytics." });
    }
});

export default router;
