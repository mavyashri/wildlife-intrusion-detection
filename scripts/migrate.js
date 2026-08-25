import { readFile } from 'node:fs/promises';
import { pool } from '../src/db.js';
const sql = await readFile(new URL('../db/001_init.sql', import.meta.url), 'utf8');
await pool.query(sql);
await pool.end();
console.log('Database migration complete');

