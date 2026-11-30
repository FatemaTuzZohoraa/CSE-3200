import { Server as HttpServer } from "http";
import { Server as IOServer } from "socket.io";
import jwt from "jsonwebtoken";
import pool from "./db";

/**
 * Real-time notifications.
 *
 * Every notification is saved in the `notifications` table first (so it is there
 * after a refresh), then pushed to the user's private room "user:<id>" if they
 * are online. A failed notification must NEVER break the request that caused it,
 * so every helper here swallows and logs its own errors.
 */

let io: IOServer | null = null;

export interface NotificationInput {
    type: string;
    title: string;
    message: string;
    link?: string | null;
    announcementId?: number | null;
}

export const initSocket = (server: HttpServer): void => {
    io = new IOServer(server, { cors: { origin: process.env.FRONTEND_URL || "*" } });

    // Only logged-in users may connect. The token is the same JWT the REST API uses.
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;
            if (typeof token !== "string") return next(new Error("AUTH_REQUIRED"));

            const data: any = jwt.verify(token, process.env.JWT_SECRET as string);
            socket.data.userId = data.id;
            next();
        } catch {
            next(new Error("AUTH_INVALID"));
        }
    });

    io.on("connection", (socket) => {
        socket.join(`user:${socket.data.userId}`);
    });
};

/** Save one notification and push it live. Returns nothing; never throws. */
export const notify = async (userId: number | string, n: NotificationInput): Promise<void> => {
    try {
        const result = await pool.query(
            `INSERT INTO notifications (user_id, announcement_id, type, title, message, link)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, type, title, message, link, is_read, created_at`,
            [userId, n.announcementId ?? null, n.type, n.title, n.message, n.link ?? null]
        );
        io?.to(`user:${userId}`).emit("notification:new", result.rows[0]);
    } catch (error) {
        console.error("[Notify Error]", error);
    }
};

/** Same notification for many users. */
export const notifyMany = async (userIds: Array<number | string>, n: NotificationInput): Promise<void> => {
    await Promise.all([...new Set(userIds.map(String))].map((id) => notify(id, n)));
};

/** Notify every current member of a club. */
export const notifyClubMembers = async (clubId: number, n: NotificationInput): Promise<void> => {
    try {
        const members = await pool.query(
            "SELECT user_id FROM club_members WHERE club_id = $1 AND left_at IS NULL",
            [clubId]
        );
        await notifyMany(members.rows.map((r) => r.user_id), n);
    } catch (error) {
        console.error("[Notify Club Members Error]", error);
    }
};

/** Notify the current leaders (president etc.) of a club. */
export const notifyClubLeaders = async (clubId: number, n: NotificationInput): Promise<void> => {
    try {
        const leaders = await pool.query(
            "SELECT user_id FROM club_leaderships WHERE club_id = $1 AND ended_at IS NULL",
            [clubId]
        );
        await notifyMany(leaders.rows.map((r) => r.user_id), n);
    } catch (error) {
        console.error("[Notify Club Leaders Error]", error);
    }
};

/** Notify the student behind an event registration. */
export const notifyRegistrant = async (regId: number, n: Omit<NotificationInput, "message"> & { message: (eventTitle: string) => string }): Promise<void> => {
    try {
        const r = await pool.query(
            `SELECT er.user_id, e.title FROM event_registrations er
             JOIN events e ON e.id = er.event_id WHERE er.id = $1`,
            [regId]
        );
        if (r.rows.length === 0) return;
        await notify(r.rows[0].user_id, { ...n, message: n.message(r.rows[0].title) });
    } catch (error) {
        console.error("[Notify Registrant Error]", error);
    }
};
