require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({ connectionString: process.env.DATABASE_URL });
const emails = [
  'dsw@ruet.ac.bd',
  '1990001@student.ruet.ac.bd','1990002@student.ruet.ac.bd','1990003@student.ruet.ac.bd',
  '1990004@student.ruet.ac.bd','1990005@student.ruet.ac.bd','1990006@student.ruet.ac.bd',
];
p.query(`UPDATE users SET is_verified=true, verification_token=NULL WHERE email=ANY($1)`, [emails])
  .then(r => { console.log('Verified rows:', r.rowCount); return p.end(); })
  .catch(e => { console.error(e.message); p.end(); });
