import { Request, Response, NextFunction } from "express";
import pool from "../db";

/** Is this user the CURRENT president of this club? */
export const isPresidentOfClub = async (clubId: number, userId: number | string): Promise<boolean> => {
    const result = await pool.query(
        `SELECT 1 FROM club_leaderships
         WHERE club_id = $1 AND user_id = $2 AND ended_at IS NULL`,
        [clubId, userId]
    );
    return result.rows.length > 0;
};

/**
 * requireClubPresident (moved here from memberships.ts, same behaviour)
 * Only the CURRENT president of the club in :id may pass. Place AFTER `authenticate`.
 */
export const requireClubPresident = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
        const clubId = Number(req.params.id);

        if (!Number.isInteger(clubId)) {
            return res.status(400).json({ success: false, message: "Invalid club id" });
        }

        if (!(await isPresidentOfClub(clubId, req.user!.id))) {
            return res.status(403).json({
                success: false,
                message: "Only the president of this club can do this."
            });
        }

        next();
    } catch (error) {
        console.error("[Club President Check Error]", error);
        return res.status(500).json({
            success: false,
            message: "Could not verify your club role. Please try again."
        });
    }
};

/** member_role values that grant club-dashboard access (besides the president). */
export const CLUB_ADMIN_ROLES = ["admin", "vice_president", "general_secretary"];

/** Is this user an admin of this specific club? (current president OR admin-level active member) */
export const isClubAdmin = async (clubId: number, userId: number | string): Promise<boolean> => {
    if (await isPresidentOfClub(clubId, userId)) return true;
    const result = await pool.query(
        `SELECT 1 FROM club_members
         WHERE club_id = $1 AND user_id = $2 AND left_at IS NULL AND member_role = ANY($3::text[])`,
        [clubId, userId, CLUB_ADMIN_ROLES]
    );
    return result.rows.length > 0;
};

/** requireClubAdmin: only admins of the club in :id may pass. Place AFTER `authenticate`. */
export const requireClubAdmin = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
        const clubId = Number(req.params.id);
        if (!Number.isInteger(clubId)) {
            return res.status(400).json({ success: false, message: "Invalid club id" });
        }
        if (!(await isClubAdmin(clubId, req.user!.id))) {
            return res.status(403).json({ success: false, message: "Only admins of this club can access its dashboard." });
        }
        next();
    } catch (error) {
        console.error("[Club Admin Check Error]", error);
        return res.status(500).json({ success: false, message: "Could not verify your club role. Please try again." });
    }
};

// ---------------- Event access ----------------

export type EventAccess = "manager" | "viewer" | null;

/**
 * What may this user do with this event?
 *  - "manager": current president of a host club that is still APPROVED (full control)
 *  - "viewer":  the president a host club had when it was DISSOLVED (read-only history)
 *  - null:      nothing
 * Suspended clubs give no access either: their events are frozen and hidden.
 */
export const getEventAccess = async (eventId: number, userId: number | string): Promise<EventAccess> => {
    const manager = await pool.query(
        `SELECT 1
         FROM event_clubs ec
         JOIN clubs c ON c.id = ec.club_id AND c.status = 'approved'
         JOIN club_leaderships l
           ON l.club_id = ec.club_id AND l.user_id = $2 AND l.ended_at IS NULL
         WHERE ec.event_id = $1`,
        [eventId, userId]
    );
    if (manager.rows.length > 0) return "manager";

    // The dissolution sets the leadership's ended_at to exactly clubs.dissolved_at,
    // so equality identifies "the president at the time", not earlier presidents.
    const viewer = await pool.query(
        `SELECT 1
         FROM event_clubs ec
         JOIN clubs c ON c.id = ec.club_id AND c.status = 'dissolved'
         JOIN club_leaderships l
           ON l.club_id = c.id AND l.user_id = $2 AND l.ended_at = c.dissolved_at
         WHERE ec.event_id = $1`,
        [eventId, userId]
    );
    return viewer.rows.length > 0 ? "viewer" : null;
};

const eventGate = (allowViewer: boolean) =>
    async (req: Request, res: Response, next: NextFunction): Promise<any> => {
        try {
            const eventId = Number(req.params.id);

            if (!Number.isInteger(eventId)) {
                return res.status(400).json({ success: false, message: "Invalid event id" });
            }

            const exists = await pool.query("SELECT 1 FROM events WHERE id = $1", [eventId]);
            if (exists.rows.length === 0) {
                return res.status(404).json({ success: false, message: "Event not found" });
            }

            const access = await getEventAccess(eventId, req.user!.id);

            if (access === "manager" || (allowViewer && access === "viewer")) {
                return next();
            }

            return res.status(403).json({
                success: false,
                message: access === "viewer"
                    ? "This event's club has been dissolved, so it can only be viewed."
                    : "Only the president of an active hosting club can manage this event."
            });
        } catch (error) {
            console.error("[Event Access Check Error]", error);
            return res.status(500).json({
                success: false,
                message: "Could not verify your permission. Please try again."
            });
        }
    };

/** Full control: current president of an approved host club. */
export const requireEventManager = eventGate(false);

/** Read-only routes: managers AND the president of a dissolved host club. */
export const requireEventViewer = eventGate(true);