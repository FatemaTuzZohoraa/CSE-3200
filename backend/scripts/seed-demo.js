/**
 * seed-demo.js — Non-destructive demo seed for RUET Club Zone
 *
 * Creates:
 *   • 1 DSW Admin:  dsw@ruet.ac.bd / Admin@12345
 *   • 3 Club Presidents (students):
 *       1990001@student.ruet.ac.bd / Student@12345  (RUET Computer Club)
 *       1990002@student.ruet.ac.bd / Student@12345  (Robotics Society)
 *       1990003@student.ruet.ac.bd / Student@12345  (Debate Club)
 *   • 3 Regular members:
 *       1990004–1990006@student.ruet.ac.bd / Student@12345
 *   • 3 Clubs (approved, with president leaderships)
 *   • Members added to clubs
 *   • 3 Achievements (all status='verified' – pre-existing / legacy ones)
 *   • 2 Achievements status='pending' (for DSW review testing)
 *
 * Run from backend/:  node scripts/seed-demo.js
 * Safe to re-run:  all inserts use ON CONFLICT DO NOTHING / DO UPDATE.
 */
require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const HASH_ROUNDS = 10;
const STUDENT_PW  = 'Student@12345';
const ADMIN_PW    = 'Admin@12345';

const USERS = [
  { email: 'dsw@ruet.ac.bd',                   name: 'Prof. Dr. Rahman (DSW)',  role: 'admin',   pw: ADMIN_PW },
  { email: '1990001@student.ruet.ac.bd',        name: 'Rafiul Islam',           role: 'student', pw: STUDENT_PW },
  { email: '1990002@student.ruet.ac.bd',        name: 'Sumaiya Akter',          role: 'student', pw: STUDENT_PW },
  { email: '1990003@student.ruet.ac.bd',        name: 'Mahmudul Hasan',         role: 'student', pw: STUDENT_PW },
  { email: '1990004@student.ruet.ac.bd',        name: 'Nusrat Jahan',           role: 'student', pw: STUDENT_PW },
  { email: '1990005@student.ruet.ac.bd',        name: 'Shakib Al Hassan',       role: 'student', pw: STUDENT_PW },
  { email: '1990006@student.ruet.ac.bd',        name: 'Fatema Begum',           role: 'student', pw: STUDENT_PW },
];

const CLUBS = [
  {
    email: '1990001@student.ruet.ac.bd',
    club: {
      name: 'RUET Computer Club', category: 'Technology',
      description: 'The premier technology club of RUET, fostering programming excellence, hackathon culture, and open-source contribution since 2005. We run weekly coding contests, workshops on AI/ML, and an annual inter-university hackathon.',
      advisor_name: 'Dr. Md. Shahidur Rahman', advisor_email: 'shahidur@ruet.ac.bd', advisor_department: 'CSE Department',
    },
  },
  {
    email: '1990002@student.ruet.ac.bd',
    club: {
      name: 'RUET Robotics Society', category: 'Robotics',
      description: 'Building the engineers of tomorrow through hands-on robotics, embedded systems, and automation. We compete in national and international robotics championships including IUPC and RoboFest.',
      advisor_name: 'Prof. Dr. Anisur Rahman', advisor_email: 'anisur@ruet.ac.bd', advisor_department: 'EEE Department',
    },
  },
  {
    email: '1990003@student.ruet.ac.bd',
    club: {
      name: 'RUET Debate Club', category: 'Academic',
      description: 'Sharpening critical thinking and public speaking through competitive debate. We participate in British Parliamentary, Asian Parliamentary, and World Schools formats at national and international tournaments.',
      advisor_name: 'Prof. Nasrin Sultana', advisor_email: 'nasrin@ruet.ac.bd', advisor_department: 'Humanities Department',
    },
  },
];

// Extra members: [presidentEmail, memberEmail, role, position]
const EXTRA_MEMBERS = [
  ['1990001@student.ruet.ac.bd', '1990004@student.ruet.ac.bd', 'vice_president', 'Vice President'],
  ['1990002@student.ruet.ac.bd', '1990005@student.ruet.ac.bd', 'general_secretary', 'General Secretary'],
  ['1990003@student.ruet.ac.bd', '1990006@student.ruet.ac.bd', 'executive', 'Executive Member'],
  ['1990001@student.ruet.ac.bd', '1990005@student.ruet.ac.bd', 'member', null],
];

const ACHIEVEMENTS = [
  // Verified (legacy)
  {
    presidentEmail: '1990001@student.ruet.ac.bd',
    memberEmail: '1990004@student.ruet.ac.bd',
    data: {
      title: 'Champion — BUET Inter-University Hackathon 2024',
      competition: 'BUET 24-Hour Hackathon', rank_label: '1st Place',
      description: 'Team RCC Coders developed an AI-powered flood prediction system using satellite imagery and machine learning. Competed against 48 teams from 12 universities.',
      achieved_on: '2024-03-15', level: 'national',
      proof_url: 'https://drive.google.com/file/d/1BxampleHackathonCertificate/view',
      status: 'verified',
    },
  },
  {
    presidentEmail: '1990002@student.ruet.ac.bd',
    memberEmail: '1990005@student.ruet.ac.bd',
    data: {
      title: 'Runner-up — Bangladesh Robotics Olympiad 2024',
      competition: 'Bangladesh Robotics Olympiad', rank_label: '2nd Place',
      description: 'RUET Robotics Society fielded a line-following robot capable of dynamic obstacle avoidance. Finished second nationally among 32 university teams.',
      achieved_on: '2024-06-20', level: 'national',
      proof_url: 'https://drive.google.com/file/d/1CxampleRoboticsCertificate/view',
      status: 'verified',
    },
  },
  {
    presidentEmail: '1990003@student.ruet.ac.bd',
    memberEmail: '1990006@student.ruet.ac.bd',
    data: {
      title: 'Best Speaker — DU Inter-University Debate Fest 2024',
      competition: 'DU Inter-University Debate Fest', rank_label: 'Best Speaker Award',
      description: 'Fatema Begum of RUET Debate Club won the Best Speaker award in the semi-final round of the Asian Parliamentary format debate, impressing judges with her rebuttal skills.',
      achieved_on: '2024-09-05', level: 'national',
      proof_url: 'https://drive.google.com/file/d/1DxampleDebateCertificate/view',
      status: 'verified',
    },
  },
  // Pending (for DSW review)
  {
    presidentEmail: '1990001@student.ruet.ac.bd',
    memberEmail: '1990004@student.ruet.ac.bd',
    data: {
      title: 'Finalist — ACM ICPC Dhaka Regional 2024',
      competition: 'ACM ICPC Dhaka Regional', rank_label: 'Finalist (Top 10)',
      description: 'Team RCC placed in the top 10 at the ACM ICPC Dhaka Regional Site, solving 5 out of 9 problems. Qualification for the Asia-Pacific Regional is pending.',
      achieved_on: '2024-11-10', level: 'international',
      proof_url: 'https://drive.google.com/file/d/1ExampleICPCResult/view',
      status: 'pending',
    },
  },
  {
    presidentEmail: '1990002@student.ruet.ac.bd',
    memberEmail: null,
    data: {
      title: 'Gold Medal — IUT 9th ICT Fest Robotics 2024',
      competition: 'IUT 9th ICT Fest', rank_label: 'Gold Medal',
      description: 'RUET Robotics Society won the gold medal in the autonomous robot navigation challenge, completing a complex maze 40% faster than the nearest competitor.',
      achieved_on: '2024-10-28', level: 'national',
      proof_url: 'https://drive.google.com/file/d/1FxampleIUTGoldMedal/view',
      status: 'pending',
    },
  },
];

async function seed() {
  const client = await pool.connect();
  try {
    // ── 1. Users ───────────────────────────────────────────────────
    console.log('\n[1] Creating users…');
    const userIds = {};
    for (const u of USERS) {
      const hash = await bcrypt.hash(u.pw, HASH_ROUNDS);
      const r = await client.query(
        `INSERT INTO users (name, email, password_hash, role, is_verified)
         VALUES ($1, $2, $3, $4, true)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, is_verified = true
         RETURNING id`,
        [u.name, u.email, hash, u.role]
      );
      userIds[u.email] = r.rows[0].id;
      console.log(`   ✓ ${u.email} → id ${r.rows[0].id}`);
    }

    // ── 2. Clubs ───────────────────────────────────────────────────
    console.log('\n[2] Creating clubs…');
    const clubIds = {};
    for (const { email, club } of CLUBS) {
      const presidentId = userIds[email];
      // Insert or fetch club
      const existing = await client.query(`SELECT id FROM clubs WHERE name = $1`, [club.name]);
      let clubId;
      if (existing.rows.length > 0) {
        clubId = existing.rows[0].id;
        await client.query(`UPDATE clubs SET status='approved' WHERE id=$1`, [clubId]);
        console.log(`   ~ Club "${club.name}" already exists (id ${clubId}), ensured approved`);
      } else {
        const r = await client.query(
          `INSERT INTO clubs (name, category, description, advisor_name, advisor_email, advisor_department, status)
           VALUES ($1,$2,$3,$4,$5,$6,'approved') RETURNING id`,
          [club.name, club.category, club.description,
           club.advisor_name, club.advisor_email, club.advisor_department]
        );
        clubId = r.rows[0].id;
        console.log(`   ✓ Created club "${club.name}" (id ${clubId})`);
      }
      clubIds[email] = clubId;

      // Status history (required for /api/clubs/mine) — always safe to insert a new row
      await client.query(
        `INSERT INTO club_status_history (club_id, action, acted_by, comment)
         SELECT $1,'approved',$2,'Approved via seed script'
         WHERE NOT EXISTS (
           SELECT 1 FROM club_status_history
           WHERE club_id=$1 AND action='approved'
         )`,
        [clubId, userIds['dsw@ruet.ac.bd']]
      );

      // President as club_member FIRST (required by FK on club_leaderships)
      await client.query(
        `INSERT INTO club_members (club_id, user_id, member_role)
         VALUES ($1, $2, 'president')
         ON CONFLICT (club_id, user_id) DO UPDATE SET member_role='president', left_at=NULL`,
        [clubId, presidentId]
      );

      // Leadership — only add if no active president row exists for this user+club
      await client.query(
        `INSERT INTO club_leaderships (club_id, user_id)
         SELECT $1,$2
         WHERE NOT EXISTS (
           SELECT 1 FROM club_leaderships
           WHERE club_id=$1 AND user_id=$2 AND ended_at IS NULL
         )`,
        [clubId, presidentId]
      );
      // End any other active leadership for this club
      await client.query(
        `UPDATE club_leaderships SET ended_at = NOW()
         WHERE club_id = $1 AND user_id <> $2 AND ended_at IS NULL`,
        [clubId, presidentId]
      );
      console.log(`   ✓ ${email} set as president of club ${clubId}`);
    }

    // ── 3. Extra members ───────────────────────────────────────────
    console.log('\n[3] Adding extra members…');
    for (const [presEmail, memberEmail, role, position] of EXTRA_MEMBERS) {
      const clubId   = clubIds[presEmail];
      const memberId = userIds[memberEmail];
      if (!clubId || !memberId) continue;
      await client.query(
        `INSERT INTO club_members (club_id, user_id, member_role, position)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (club_id, user_id) DO UPDATE SET member_role=$3, position=$4, left_at=NULL`,
        [clubId, memberId, role, position]
      );
      console.log(`   ✓ ${memberEmail} → ${role} of club ${clubId}`);
    }

    // ── 4. Achievements ────────────────────────────────────────────
    console.log('\n[4] Seeding achievements…');
    const dswId = userIds['dsw@ruet.ac.bd'];
    for (const ach of ACHIEVEMENTS) {
      const clubId   = clubIds[ach.presidentEmail];
      const presId   = userIds[ach.presidentEmail];
      const memberId = ach.memberEmail ? userIds[ach.memberEmail] : null;
      const d        = ach.data;

      // Avoid exact duplicate titles per club
      const dup = await client.query(
        `SELECT id FROM achievements WHERE club_id=$1 AND title=$2 LIMIT 1`,
        [clubId, d.title]
      );
      if (dup.rows.length > 0) {
        console.log(`   ~ Achievement "${d.title}" already exists, skipping`);
        continue;
      }

      await client.query(
        `INSERT INTO achievements
           (club_id, user_id, title, competition, rank_label, description,
            achieved_on, level, proof_url, status,
            verified_by, verified_at, submitted_at, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
                 $11, CASE WHEN $10='verified' THEN NOW() ELSE NULL END,
                 NOW(), $12)`,
        [clubId, memberId, d.title, d.competition, d.rank_label, d.description,
         d.achieved_on, d.level, d.proof_url, d.status,
         d.status === 'verified' ? dswId : null, presId]
      );
      console.log(`   ✓ [${d.status}] "${d.title}"`);
    }

    console.log('\n✅ Seed complete!\n');
    console.log('═══════════════════════════════════════════════════════');
    console.log('  TEST LOGIN CREDENTIALS');
    console.log('═══════════════════════════════════════════════════════');
    console.log('  DSW Admin:');
    console.log('    Email   : dsw@ruet.ac.bd');
    console.log('    Password: Admin@12345');
    console.log('');
    console.log('  Club Presidents (all password: Student@12345):');
    console.log('    1990001@student.ruet.ac.bd  (RUET Computer Club president)');
    console.log('    1990002@student.ruet.ac.bd  (Robotics Society president)');
    console.log('    1990003@student.ruet.ac.bd  (Debate Club president)');
    console.log('');
    console.log('  Regular members (all password: Student@12345):');
    console.log('    1990004@student.ruet.ac.bd  (RCC Vice-President, also in clubs)');
    console.log('    1990005@student.ruet.ac.bd  (Robotics Gen. Secretary)');
    console.log('    1990006@student.ruet.ac.bd  (Debate Club executive)');
    console.log('═══════════════════════════════════════════════════════');

  } catch (err) {
    console.error('\n❌ Seed failed:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
