import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./routes/auth";
import clubRoutes from "./routes/clubs";
import adminClubRoutes from "./routes/adminClubs";
import eventRoutes from "./routes/events";
import membershipRoutes from "./routes/memberships";
import exportRoutes from "./routes/exports";
import notificationRoutes from "./routes/notifications";
import achievementRoutes from "./routes/achievements";
import analyticsRoutes from "./routes/analytics";
import recommendationRoutes from "./routes/recommendations";
import clubExtraRoutes from "./routes/clubExtras";
import clubDeletionRoutes from "./routes/clubDeletion";
import presidentHandoverRoutes from "./routes/presidentHandover";
import clubDashboardRoutes from "./routes/clubDashboard";
import dswVerificationRoutes from "./routes/dswVerifications";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import http from "http";
import { initSocket } from "./realtime";

dotenv.config();

// Tokens are signed with JWT_SECRET. If it is missing, the code falls back to a
// secret that is public in the repo, and anyone could forge an admin token.
// Refuse to start instead.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    console.error("[Server] JWT_SECRET is missing or too short (minimum 16 characters). Set it in backend/.env and restart.");
    process.exit(1);
}

const app = express();

// Behind Render's proxy: needed so rate limiting sees the real client IP
app.set("trust proxy", 1);

// Global Middlewares
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: process.env.FRONTEND_URL || true }));
app.use(express.json({ limit: "100kb" }));

// Slow down password guessing and signup spam
app.use(
    "/api/auth",
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 60,
        standardHeaders: true,
        legacyHeaders: false,
        message: { success: false, message: "Too many attempts. Please wait a few minutes and try again." }
    })
);

// API Routes
app.use("/api/auth", authRoutes);
// Club admin dashboard MUST come before clubRoutes because clubRoutes has
// a catch-all GET /:id that would otherwise swallow /my-memberships etc.
app.use("/api/clubs", clubDashboardRoutes);
app.use("/api/clubs", clubRoutes);
app.use("/api/admin/clubs", adminClubRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/achievements", achievementRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/recommendations", recommendationRoutes);
// Membership applications: /api/clubs/:id/applications, /api/applications/mine, ...
// Every route inside carries its own authenticate, so nothing public is blocked.
app.use("/api", membershipRoutes);
app.use("/api", clubExtraRoutes);
app.use("/api", exportRoutes);
app.use("/api", clubDeletionRoutes);
app.use("/api", presidentHandoverRoutes);
// DSW admin portals: /api/dsw/achievements
app.use("/api/dsw", dswVerificationRoutes);

// Health check endpoint
app.get("/", (req: Request, res: Response) => {
    res.json({
        success: true,
        message: "RUET Club Management API is running",
        timestamp: new Date().toISOString()
    });
});

// 404 Route Handler
app.use((req: Request, res: Response) => {
    res.status(404).json({
        success: false,
        message: "API Route not found"
    });
});

const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);
initSocket(httpServer);

httpServer.listen(PORT, () => {
    console.log(`[Server] RUET Club Management backend running on http://localhost:${PORT}`);
});

