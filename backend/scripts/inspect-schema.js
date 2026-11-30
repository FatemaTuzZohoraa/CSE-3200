require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({ connectionString: process.env.DATABASE_URL });

// Check users table columns to find email_verified column name
p.query(`SELECT column_name, column_default, is_nullable FROM information_schema.columns WHERE table_name='users' ORDER BY ordinal_position`)
  .then(r => { console.log('users cols:', JSON.stringify(r.rows.map(x=>({n:x.column_name,d:x.column_default,null:x.is_nullable})))); return p.end(); })
  .catch(e => { console.error(e.message); p.end(); });
