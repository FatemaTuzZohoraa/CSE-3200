require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const p = new Pool({ connectionString: process.env.DATABASE_URL });
p.query(fs.readFileSync(process.argv[2], 'utf8'))
  .then(() => p.query('select status, count(1) from achievements group by 1'))
  .then(r => { console.log('OK', JSON.stringify(r.rows)); return p.end(); })
  .catch(e => { console.error('ERR', e.message); p.end(); });
