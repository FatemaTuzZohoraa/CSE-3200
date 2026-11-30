import express, { Request, Response } from "express";
import pool from "../db";
import { authenticate, requireAdmin } from "../middleware/auth";

const router = express.Router();

/** GET /api/analytics/admin  (admin only): KPIs and chart data for the dashboard. */
router.get("/admin", authenticate, requireAdmin, async (_req: Request, res: Response): Promise<any> => {
    try {
        const [kpi, perDay, topClubs, perMonth, attendance, statuses, activeStudents] = await Promise.all([
            pool.query(`
                SELECT (SELECT COUNT(*)::int FROM users) AS users,
                       (SELECT COUNT(*)::int FROM clubs WHERE status = 'approved') AS clubs,
                       (SELECT COUNT(*)::int FROM clubs WHERE status = 'pending') AS pending_clubs,
                       (SELECT COUNT(*)::int FROM events WHERE status <> 'cancelled') AS events,
                       (SELECT COUNT(*)::int FROM event_registrations WHERE status <> 'cancelled') AS registrations,
                       (SELECT COUNT(*)::int FROM event_registrations WHERE status = 'attended') AS attended,
                       (SELECT COALESCE(SUM(amount), 0)::float8 FROM payments WHERE status = 'success') AS revenue`),
            pool.query(`
                SELECT to_char(d::date, 'DD Mon') AS label, COALESCE(COUNT(r.id), 0)::int AS registrations
                FROM generate_series(CURRENT_DATE - 29, CURRENT_DATE, '1 day') d
                LEFT JOIN event_registrations r
                  ON (r.registered_at AT TIME ZONE 'Asia/Dhaka')::date = d::date AND r.status <> 'cancelled'
                GROUP BY d ORDER BY d`),
            pool.query(`
                SELECT c.name, COUNT(m.user_id)::int AS members
                FROM clubs c LEFT JOIN club_members m ON m.club_id = c.id AND m.left_at IS NULL
                WHERE c.status = 'approved'
                GROUP BY c.id ORDER BY members DESC, c.name LIMIT 8`),
            pool.query(`
                SELECT to_char(m, 'Mon YY') AS label,
                       (SELECT COUNT(*)::int FROM events e
                         WHERE date_trunc('month', e.start_at AT TIME ZONE 'Asia/Dhaka') = m AND e.status <> 'cancelled') AS events
                FROM generate_series(date_trunc('month', NOW() AT TIME ZONE 'Asia/Dhaka') - interval '5 months',
                                     date_trunc('month', NOW() AT TIME ZONE 'Asia/Dhaka'), '1 month') m
                ORDER BY m`),
            pool.query(`
                SELECT e.title,
                       COUNT(*) FILTER (WHERE r.status IN ('registered', 'attended'))::int AS confirmed,
                       COUNT(*) FILTER (WHERE r.status = 'attended')::int AS attended
                FROM events e JOIN event_registrations r ON r.event_id = e.id
                WHERE e.start_at < NOW() AND e.status <> 'cancelled'
                GROUP BY e.id ORDER BY e.start_at DESC LIMIT 6`),
            pool.query(`SELECT status, COUNT(*)::int AS count FROM event_registrations GROUP BY status ORDER BY status`),
            pool.query(`
                SELECT u.name, COUNT(*)::int AS attended
                FROM event_registrations r JOIN users u ON u.id = r.user_id
                WHERE r.status = 'attended'
                GROUP BY u.id ORDER BY attended DESC, u.name LIMIT 5`)
        ]);

        return res.json({
            success: true,
            kpi: kpi.rows[0],
            registrationsPerDay: perDay.rows,
            topClubs: topClubs.rows,
            eventsPerMonth: perMonth.rows,
            attendance: attendance.rows.reverse(),
            registrationStatuses: statuses.rows,
            activeStudents: activeStudents.rows
        });
    } catch (error) {
        console.error("[Admin Analytics Error]", error);
        return res.status(500).json({ success: false, message: "Could not load analytics." });
    }
});

/** GET /api/analytics/leader  ->  one block per club the user presides over (empty list = not a leader). */
router.get("/leader", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const clubs = await pool.query(
            `SELECT c.id, c.name FROM club_leaderships l JOIN clubs c ON c.id = l.club_id
             WHERE l.user_id = $1 AND l.ended_at IS NULL AND c.status = 'approved' ORDER BY c.name`,
            [req.user!.id]
        );

        const result = [];
        for (const club of clubs.rows) {
            const [stats, events, growth] = await Promise.all([
                pool.query(
                    `SELECT (SELECT COUNT(*)::int FROM club_members WHERE club_id = $1 AND left_at IS NULL) AS members,
                            (SELECT COUNT(*)::int FROM membership_applications WHERE club_id = $1 AND status = 'pending') AS pending_applications,
                            (SELECT COUNT(*)::int FROM event_clubs WHERE club_id = $1) AS events`,
                    [club.id]
                ),
                pool.query(
                    `SELECT e.id, e.title,
                            COUNT(r.id) FILTER (WHERE r.status IN ('registered', 'attended'))::int AS confirmed,
                            COUNT(r.id) FILTER (WHERE r.status = 'attended')::int AS attended
                     FROM events e
                     JOIN event_clubs ec ON ec.event_id = e.id AND ec.club_id = $1
                     LEFT JOIN event_registrations r ON r.event_id = e.id
                     WHERE e.status <> 'cancelled'
                     GROUP BY e.id ORDER BY e.start_at DESC LIMIT 6`,
                    [club.id]
                ),
                pool.query(
                    `SELECT to_char(m, 'Mon YY') AS label,
                            (SELECT COUNT(*)::int FROM club_members cm
                              WHERE cm.club_id = $1 AND date_trunc('month', cm.joined_at AT TIME ZONE 'Asia/Dhaka') = m) AS joined
                     FROM generate_series(date_trunc('month', NOW() AT TIME ZONE 'Asia/Dhaka') - interval '5 months',
                                          date_trunc('month', NOW() AT TIME ZONE 'Asia/Dhaka'), '1 month') m
                     ORDER BY m`,
                    [club.id]
                )
            ]);

            result.push({ club, stats: stats.rows[0], events: events.rows.reverse(), memberGrowth: growth.rows });
        }

        return res.json({ success: true, clubs: result });
    } catch (error) {
        console.error("[Leader Analytics Error]", error);
        return res.status(500).json({ success: false, message: "Could not load analytics." });
    }
});

export default router;
