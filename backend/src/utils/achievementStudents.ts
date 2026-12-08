import pool from "../db";

export interface LinkedStudent {
    user_id: number;
    name: string;
    email: string;
    roll: string;
}

/** Extract student roll from a RUET EduMail (or local part before @). */
export const extractRoll = (email: string): string => {
    const at = email.indexOf("@");
    return at > 0 ? email.slice(0, at) : email;
};

/**
 * Parse student identifiers from an array of strings or a comma/newline/semicolon-separated string.
 * Each item can be a student roll (e.g. "2203095") or email (e.g. "2203095@student.ruet.ac.bd").
 */
export const parseStudentIdentifiers = (input: unknown): string[] => {
    const rawList: string[] = Array.isArray(input)
        ? input.filter((v): v is string => typeof v === "string")
        : typeof input === "string"
        ? input.split(/[\n,;]+/)
        : [];

    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of rawList) {
        const trimmed = item.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            out.push(trimmed);
        }
    }
    return out;
};

/** Look up a single non-admin user by exact email or exact roll (local part before @). */
export const resolveStudentByQuery = async (rawQuery: string): Promise<LinkedStudent | null> => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return null;

    const isEmail = q.includes("@");
    const result = await pool.query(
        isEmail
            ? `SELECT id, name, email FROM users WHERE LOWER(email) = $1 AND role <> 'admin' LIMIT 1`
            : `SELECT id, name, email FROM users WHERE LOWER(SPLIT_PART(email, '@', 1)) = $1 AND role <> 'admin' LIMIT 1`,
        [q]
    );

    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
        user_id: Number(row.id),
        name: row.name,
        email: row.email,
        roll: extractRoll(row.email),
    };
};

/**
 * Resolve a list of student roll/email identifiers (plus optional numeric userIds)
 * into deduplicated user IDs. Reports any identifiers that did not match a student.
 */
export const resolveStudents = async (
    identifiers: string[],
    extraUserIds: number[] = []
): Promise<{ userIds: number[]; missing: string[] }> => {
    const idSet = new Set<number>();
    const missing: string[] = [];

    for (const uid of extraUserIds) {
        if (Number.isInteger(uid) && uid > 0) idSet.add(uid);
    }

    for (const raw of identifiers) {
        const student = await resolveStudentByQuery(raw);
        if (!student) {
            missing.push(raw);
        } else {
            idSet.add(student.user_id);
        }
    }

    return { userIds: Array.from(idSet), missing };
};

/** Replace the linked students for an achievement in `achievement_students`. */
export const syncAchievementStudents = async (achievementId: number, userIds: number[]): Promise<void> => {
    await pool.query(`DELETE FROM achievement_students WHERE achievement_id = $1`, [achievementId]);
    if (userIds.length === 0) return;

    await pool.query(
        `INSERT INTO achievement_students (achievement_id, user_id)
         SELECT $1, UNNEST($2::bigint[])
         ON CONFLICT DO NOTHING`,
        [achievementId, userIds]
    );
};

/** SQL expression returning JSON array of linked students for achievement alias `a`. */
export const LINKED_STUDENTS_SQL = `
    COALESCE((
        SELECT json_agg(
            json_build_object(
                'user_id', u_s.id,
                'name', u_s.name,
                'email', u_s.email,
                'roll', SPLIT_PART(u_s.email, '@', 1)
            )
            ORDER BY u_s.name ASC
        )
        FROM (
            SELECT DISTINCT uid FROM (
                SELECT ast.user_id AS uid FROM achievement_students ast WHERE ast.achievement_id = a.id
                UNION
                SELECT a.user_id AS uid WHERE a.user_id IS NOT NULL
            ) combined
        ) ids
        JOIN users u_s ON u_s.id = ids.uid
    ), '[]'::json) AS linked_students`;

/** Latest pending or rejected deletion request for achievement alias `a`. */
export const DELETION_REQUEST_SQL = `
    (
        SELECT row_to_json(dr_row)
        FROM (
            SELECT adr.id, adr.status, adr.reason, adr.admin_comment,
                   to_char(adr.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at
            FROM achievement_deletion_requests adr
            WHERE adr.achievement_id = a.id AND adr.status IN ('pending', 'rejected')
            ORDER BY adr.created_at DESC
            LIMIT 1
        ) dr_row
    ) AS deletion_request`;
