import express, { Request, Response } from "express";
import PDFDocument from "pdfkit";
import pool from "../db";
import { authenticate } from "../middleware/auth";
import { requireEventViewer, requireClubPresident } from "../middleware/clubAuth";
import { sendExport, formatDhaka, ExportColumn } from "../utils/exportTable";

const router = express.Router();

const pickFormat = (value: any) => (value === "csv" ? "csv" : "pdf");

const paymentLabel = (row: any): string => {
    if (!row.payment_status) return "Free";
    const method = row.payment_method === "bkash" ? "bKash" : "Cash";
    const state: Record<string, string> = {
        success: "Verified", pending: "Awaiting check", failed: "Rejected", refunded: "Refunded"
    };
    return `${method} - ${state[row.payment_status] || row.payment_status}`;
};

/**
 * GET /api/events/:id/registrations/export?format=pdf|csv&include=confirmed|all
 * Default "confirmed" = registered + attended. "all" adds students whose
 * payment is still awaiting verification. Cancelled are never listed.
 *
 * requireEventViewer: the president of an active host club AND the president a
 * club had when it was dissolved may download this (read-only history).
 */
router.get("/events/:id/registrations/export", authenticate, requireEventViewer,
    async (req: Request, res: Response): Promise<any> => {
        try {
            const eventId = Number(req.params.id);
            const statuses = req.query.include === "all"
                ? ["registered", "attended", "pending_payment"]
                : ["registered", "attended"];

            const eventResult = await pool.query(
                `SELECT e.title, e.start_at, e.venue, c.name AS club_name
                 FROM events e
                 LEFT JOIN event_clubs ec ON ec.event_id = e.id AND ec.is_primary
                 LEFT JOIN clubs c ON c.id = ec.club_id
                 WHERE e.id = $1`,
                [eventId]
            );
            const event = eventResult.rows[0];

            const result = await pool.query(
                `SELECT r.status, u.name, u.email,
                        p.method AS payment_method, p.status AS payment_status
                 FROM event_registrations r
                 JOIN users u ON u.id = r.user_id
                 LEFT JOIN LATERAL (
                     SELECT * FROM payments WHERE registration_id = r.id
                     ORDER BY created_at DESC, id DESC LIMIT 1
                 ) p ON TRUE
                 WHERE r.event_id = $1 AND r.status = ANY($2::text[])
                 ORDER BY u.name ASC`,
                [eventId, statuses]
            );

            const columns: ExportColumn[] = [
                { header: "#", width: 30, get: (_r, i) => String(i + 1) },
                { header: "Name", width: 140, get: (r) => r.name },
                { header: "Email", width: 165, get: (r) => r.email },
                { header: "Status", width: 70, get: (r) => (r.status === "pending_payment" ? "Pending" : r.status) },
                { header: "Payment", width: 110, get: paymentLabel }
            ];

            return sendExport(res, pickFormat(req.query.format), {
                title: `${event.title} - Registrations`,
                subtitle: `${event.club_name || ""}  |  ${formatDhaka(event.start_at)}  |  ${event.venue}`,
                filename: `${event.title}-registrations`,
                columns,
                rows: result.rows
            });
        } catch (error) {
            console.error("[Export Registrations Error]", error);
            return res.status(500).json({ success: false, message: "Could not generate the list. Please try again." });
        }
    }
);

/** GET /api/clubs/:id/members/export?format=pdf|csv. Current (not left) members only. */
router.get("/clubs/:id/members/export", authenticate, requireClubPresident,
    async (req: Request, res: Response): Promise<any> => {
        try {
            const clubId = Number(req.params.id);

            const clubResult = await pool.query("SELECT name FROM clubs WHERE id = $1", [clubId]);
            if (clubResult.rows.length === 0) {
                return res.status(404).json({ success: false, message: "Club not found" });
            }

            const result = await pool.query(
                `SELECT u.name, u.email, m.joined_at,
                        EXISTS (SELECT 1 FROM club_leaderships l
                                 WHERE l.club_id = m.club_id AND l.user_id = m.user_id
                                   AND l.ended_at IS NULL) AS is_president
                 FROM club_members m
                 JOIN users u ON u.id = m.user_id
                 WHERE m.club_id = $1 AND m.left_at IS NULL
                 ORDER BY is_president DESC, u.name ASC`,
                [clubId]
            );

            const columns: ExportColumn[] = [
                { header: "#", width: 30, get: (_r, i) => String(i + 1) },
                { header: "Name", width: 150, get: (r) => r.name },
                { header: "Email", width: 180, get: (r) => r.email },
                { header: "Role", width: 60, get: (r) => (r.is_president ? "President" : "Member") },
                { header: "Joined", width: 95, get: (r) => formatDhaka(r.joined_at).split(",")[0] }
            ];

            return sendExport(res, pickFormat(req.query.format), {
                title: `${clubResult.rows[0].name} - Member List`,
                subtitle: "Current members",
                filename: `${clubResult.rows[0].name}-members`,
                columns,
                rows: result.rows
            });
        } catch (error) {
            console.error("[Export Members Error]", error);
            return res.status(500).json({ success: false, message: "Could not generate the list. Please try again." });
        }
    }
);

/**
 * GET /api/events/:id/certificate
 * Downloads an official PDF Certificate of Participation for a student who
 * attended the event (status = 'attended').
 *
 * president_name: the current president, or (for a dissolved club, whose
 * leadership has ended) the most recent one, so old certificates stay signed.
 */
router.get("/events/:id/certificate", authenticate, async (req: Request, res: Response): Promise<any> => {
    try {
        const eventId = Number(req.params.id);
        if (!Number.isInteger(eventId)) {
            return res.status(400).json({ success: false, message: "Invalid event id." });
        }

        const result = await pool.query(
            `SELECT r.id AS reg_id, r.status, r.attended_at,
                    u.name AS student_name, u.email AS student_email,
                    e.title AS event_title, e.venue, e.start_at,
                    c.name AS club_name, c.advisor_name,
                    (SELECT pu.name FROM club_leaderships cl
                     JOIN users pu ON pu.id = cl.user_id
                     WHERE cl.club_id = c.id
                     ORDER BY (cl.ended_at IS NULL) DESC, cl.started_at DESC LIMIT 1) AS president_name
             FROM event_registrations r
             JOIN users u ON u.id = r.user_id
             JOIN events e ON e.id = r.event_id
             LEFT JOIN event_clubs ec ON ec.event_id = e.id AND ec.is_primary
             LEFT JOIN clubs c ON c.id = ec.club_id
             WHERE r.event_id = $1 AND r.user_id = $2`,
            [eventId, req.user!.id]
        );

        if (result.rows.length === 0 || result.rows[0].status !== "attended") {
            return res.status(403).json({
                success: false,
                message: "Certificates are only available after your attendance at the event has been confirmed."
            });
        }

        const row = result.rows[0];
        const roll = String(row.student_email || "").split("@")[0];
        const certCode = `RUET-CERT-${eventId}-${row.reg_id}`;
        const dateLabel = formatDhaka(row.start_at).split(",")[0];

        const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 40 });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${certCode}.pdf"`);
        doc.pipe(res);

        const w = doc.page.width;
        const h = doc.page.height;

        // Soft parchment background
        doc.rect(0, 0, w, h).fill("#FAF5EF");

        // Double decorative border
        doc.lineWidth(3).strokeColor("#78350f").rect(24, 24, w - 48, h - 48).stroke();
        doc.lineWidth(1).strokeColor("#d97706").rect(32, 32, w - 64, h - 64).stroke();

        // Top institution header
        doc.fillColor("#78350f").font("Helvetica-Bold").fontSize(14)
            .text("RAJSHAHI UNIVERSITY OF ENGINEERING & TECHNOLOGY (RUET)", 0, 62, { align: "center" });
        doc.fillColor("#b45309").font("Helvetica").fontSize(10)
            .text("OFFICE OF THE DIRECTOR OF STUDENT WELFARE (DSW)  •  RUET CLUB ZONE", 0, 82, { align: "center" });

        doc.moveDown(1.2);
        doc.fillColor("#451a03").font("Helvetica-Bold").fontSize(13)
            .text((row.club_name || "RUET Student Society").toUpperCase(), { align: "center" });

        // Main title
        doc.moveDown(0.8);
        doc.fillColor("#92400e").font("Helvetica-Bold").fontSize(28)
            .text("CERTIFICATE OF PARTICIPATION", { align: "center" });

        // Subtitle & Student Name
        doc.moveDown(0.8);
        doc.fillColor("#57534e").font("Helvetica").fontSize(12)
            .text("This is proudly presented to", { align: "center" });

        doc.moveDown(0.5);
        doc.fillColor("#1c1917").font("Helvetica-Bold").fontSize(24)
            .text(row.student_name, { align: "center" });
        doc.fillColor("#78350f").font("Helvetica").fontSize(11)
            .text(`Roll / Student ID: ${roll}   (${row.student_email})`, { align: "center" });

        // Event description
        doc.moveDown(0.9);
        doc.fillColor("#44403c").font("Helvetica").fontSize(12)
            .text("for actively participating in and attending the official event", { align: "center" });

        doc.moveDown(0.4);
        doc.fillColor("#92400e").font("Helvetica-Bold").fontSize(18)
            .text(`"${row.event_title}"`, { align: "center" });

        doc.moveDown(0.4);
        doc.fillColor("#57534e").font("Helvetica").fontSize(11)
            .text(`Held at ${row.venue} on ${dateLabel}`, { align: "center" });

        // Signatures row
        const sigY = h - 125;
        const colW = 200;
        const leftX = 70;
        const midX = (w - colW) / 2;
        const rightX = w - 70 - colW;

        doc.lineWidth(1).strokeColor("#a8a29e");
        doc.moveTo(leftX, sigY).lineTo(leftX + colW, sigY).stroke();
        doc.moveTo(midX, sigY).lineTo(midX + colW, sigY).stroke();
        doc.moveTo(rightX, sigY).lineTo(rightX + colW, sigY).stroke();

        doc.fillColor("#1c1917").font("Helvetica-Bold").fontSize(10);
        doc.text(row.president_name || "Club President", leftX, sigY + 6, { width: colW, align: "center" });
        doc.text(row.advisor_name || "Faculty Advisor", midX, sigY + 6, { width: colW, align: "center" });
        doc.text("Director of Student Welfare", rightX, sigY + 6, { width: colW, align: "center" });

        doc.fillColor("#78716c").font("Helvetica").fontSize(9);
        doc.text(`President, ${row.club_name || "Hosting Club"}`, leftX, sigY + 20, { width: colW, align: "center" });
        doc.text("Faculty Advisor", midX, sigY + 20, { width: colW, align: "center" });
        doc.text("DSW Office, RUET", rightX, sigY + 20, { width: colW, align: "center" });

        // Verification footer
        doc.fillColor("#78350f").font("Helvetica-Bold").fontSize(9)
            .text(
                `Verification Code: ${certCode}   |   Verified Attendance: ${formatDhaka(row.attended_at || row.start_at)}`,
                0,
                h - 52,
                { align: "center" }
            );

        doc.end();
    } catch (error) {
        console.error("[Certificate Export Error]", error);
        return res.status(500).json({ success: false, message: "Could not generate the certificate." });
    }
});

/**
 * GET /api/certificates/verify/:code
 * Public endpoint to verify a participation certificate code (e.g. RUET-CERT-1-12).
 */
router.get("/certificates/verify/:code", async (req: Request, res: Response): Promise<any> => {
    try {
        const raw = String(req.params.code || "").trim().toUpperCase();
        const m = raw.match(/^(?:RUET-CERT-)?(\d+)-(\d+)$/) || raw.match(/^(\d+)$/);

        if (!m) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: "Enter a valid certificate code, such as RUET-CERT-1-12."
            });
        }

        const hasEvent = m.length === 3;
        const eventId = hasEvent ? Number(m[1]) : null;
        const regId = Number(hasEvent ? m[2] : m[1]);

        const result = await pool.query(
            `SELECT r.id AS reg_id, r.event_id, r.status, r.attended_at,
                    u.name AS student_name, u.email AS student_email,
                    e.title AS event_title, e.venue, e.start_at,
                    c.name AS club_name, c.advisor_name
             FROM event_registrations r
             JOIN users u ON u.id = r.user_id
             JOIN events e ON e.id = r.event_id
             LEFT JOIN event_clubs ec ON ec.event_id = e.id AND ec.is_primary
             LEFT JOIN clubs c ON c.id = ec.club_id
             WHERE r.id = $1 AND ($2::bigint IS NULL OR r.event_id = $2) AND r.status = 'attended'`,
            [regId, eventId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                valid: false,
                message: "No verified attendance certificate matches that code."
            });
        }

        const row = result.rows[0];
        return res.json({
            success: true,
            valid: true,
            certificate: {
                code: `RUET-CERT-${row.event_id}-${row.reg_id}`,
                student_name: row.student_name,
                student_roll: String(row.student_email || "").split("@")[0],
                student_email: row.student_email,
                event_title: row.event_title,
                club_name: row.club_name,
                advisor_name: row.advisor_name,
                venue: row.venue,
                event_date: row.start_at,
                attended_at: row.attended_at
            }
        });
    } catch (error) {
        console.error("[Verify Certificate Error]", error);
        return res.status(500).json({ success: false, valid: false, message: "Could not verify certificate." });
    }
});

export default router;