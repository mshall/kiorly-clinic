#!/usr/bin/env node
// W559 (AH-C2, TEST only): a minimal `psql` stand-in for the P5 parity script inside the hash-checked migrate image (it has node and `pg`, no psql binary).
// It understands exactly the call the parity script makes: psql -X -q -At -F <sep> -v ON_ERROR_STOP=1 -c <sql>, with the connection in PG* environment variables (PGOPTIONS keeps the session read-only).
// Output is psql's unaligned, tuples-only form: values joined by the separator, one row per line, NULL as an empty string. No URL, password or value is ever printed by this file; an error prints the server message only.
'use strict';
const args = process.argv.slice(2);
const at = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
const text = at('-c');
const sep = at('-F') ?? '|';
if (typeof text !== 'string' || text.length === 0) { process.stderr.write('psql-shim: only -c <sql> is supported\n'); process.exit(2); }
const pg = require('pg');
const e = process.env;
const client = new pg.Client({
  host: e.PGHOST, port: Number(e.PGPORT || 5432), user: e.PGUSER, password: e.PGPASSWORD, database: e.PGDATABASE,
  options: e.PGOPTIONS || undefined, application_name: e.PGAPPNAME || 'w559-parity',
  connectionTimeoutMillis: Number(e.PGCONNECT_TIMEOUT || 15) * 1000, statement_timeout: 120000,
  types: { getTypeParser: () => (v) => v },
});
(async () => {
  try {
    await client.connect();
    const r = await client.query({ text, rowMode: 'array' });
    for (const row of r.rows) process.stdout.write(row.map((v) => (v === null || v === undefined ? '' : String(v))).join(sep) + '\n');
    await client.end();
    // W561: stdout is a pipe (asynchronous on Linux); exiting before it drains cut the output at about 330 KB (about 2,300 rows), so the parity compared a prefix. Exit only after every write has flushed.
    process.stdout.write('', () => process.exit(0));
  } catch (err) {
    process.stderr.write('ERROR: ' + String((err && err.message) || err).split('\n')[0].slice(0, 200) + '\n');
    process.exit(1);
  }
})();
