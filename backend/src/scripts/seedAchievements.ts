import pool from "../db";

/**
 * Seed official achievements into the database.
 * Run with: npx tsx src/scripts/seedAchievements.ts
 */
async function seed() {
    console.log("[Seed] Checking existing achievements...");
    const existing = await pool.query("SELECT COUNT(*)::int as count FROM achievements");
    if (existing.rows[0].count > 0) {
        console.log(`[Seed] Already ${existing.rows[0].count} achievements present. Skipping duplicate seed.`);
        process.exit(0);
    }

    const achievementsToSeed = [
        {
            club_id: 6, // RUET Debating Club
            user_id: 8, // Naimul Islam (President)
            title: "6th Break Team & Quarter-Finalist",
            competition: "TCDC 1st National Debate Festival 2026",
            rank_label: "Quarter-Finalist",
            level: "national",
            achieved_on: "2026-02-18",
            description: "RUET Debating Club secured the 6th Break Team position and fought through to the Quarter-Finals at the TCDC 1st National Debate Festival, competing against 32 universities nationwide.",
            certificate_url: "https://drive.google.com"
        },
        {
            club_id: 5, // Onuronon - RUET Cultural Club
            user_id: 7, // Arif Chowdhury (President)
            title: "1st Place Winner at উচ্ছ্বাসে স্পন্দন 2026",
            competition: "উচ্ছ্বাসে স্পন্দন 2026, Season 2",
            rank_label: "Champion",
            level: "national",
            achieved_on: "2026-03-05",
            description: "Onuronon secured 1st place in the cultural choir and stage performance segment at the national festival উচ্ছ্বাসে স্পন্দন 2026, Season 2.",
            certificate_url: "https://drive.google.com"
        },
        {
            club_id: 3, // Robotic Society of RUET
            user_id: 5, // Mahmudul Hasan (President)
            title: "National Champions - Autonomous Line Follower & Combat Robot",
            competition: "TechFest Bangladesh National Robotics Championship",
            rank_label: "National Champions (1st)",
            level: "national",
            achieved_on: "2025-11-20",
            description: "Robotic Society of RUET secured the 1st prize in both the Autonomous Maze Solver and 15kg Combat Robot categories against 45 participating engineering teams.",
            certificate_url: "https://drive.google.com"
        },
        {
            club_id: 8, // Team Ogrodoot - RUET Rover Team
            user_id: 10, // Zubair Hossain (President)
            title: "Global Finalist - University Rover Challenge (URC)",
            competition: "University Rover Challenge (Hanksville, Utah, USA)",
            rank_label: "Top 5 Global Finalist",
            level: "international",
            achieved_on: "2025-06-03",
            description: "Team Ogrodoot represented RUET at the Mars Desert Research Station in Utah, USA, achieving 5th place globally in the Autonomous Traversal and Science Soil Analysis mission.",
            certificate_url: "https://urc.marssociety.org"
        },
        {
            club_id: 1, // RUET Computing Society
            user_id: 3, // Tanvir Ahmed (President)
            title: "ICPC Asia Dhaka Regional Contest - Top 5 Institutional Ranking",
            competition: "International Collegiate Programming Contest (ICPC Asia Regional)",
            rank_label: "Top 5 Rank",
            level: "international",
            achieved_on: "2025-12-10",
            description: "RUET Computing Society represented RUET with two teams finishing in the top 10 standings at the ICPC Asia Dhaka Regional, securing a medal position in competitive algorithms.",
            certificate_url: "https://icpc.global"
        }
    ];

    for (const a of achievementsToSeed) {
        // Verify club exists
        const c = await pool.query("SELECT id, name FROM clubs WHERE id = $1", [a.club_id]);
        if (c.rows.length === 0) {
            console.log(`[Seed] Club id ${a.club_id} not found, skipping.`);
            continue;
        }

        await pool.query(
            `INSERT INTO achievements (club_id, title, competition, rank_label, description, achieved_on, level, certificate_url, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [a.club_id, a.title, a.competition, a.rank_label, a.description, a.achieved_on, a.level, a.certificate_url, a.user_id]
        );
        console.log(`[Seed] Seeded achievement "${a.title}" for ${c.rows[0].name}`);
    }

    console.log("[Seed] Completed successfully!");
    process.exit(0);
}

seed().catch(err => {
    console.error("[Seed Error]", err);
    process.exit(1);
});
