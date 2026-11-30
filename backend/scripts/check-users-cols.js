require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({ connectionString: process.env.DATABASE_URL });
p.query("SELECT column_name FROM information_schema.columns WHERE table_name='users' ORDER BY ordinal_position")
  .then(r => { r.rows.forEach(c => console.log(c.column_name)); p.end(); })
  .catch(e => { console.error(e.message); p.end(); });
