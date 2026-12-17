// Khởi động PostgreSQL thật (embedded-postgres) cổng 5544, dữ liệu ở ../.pgdata, db "qlpt".
// Dùng: node dev-db.mjs [--reset]   (--reset: xóa db qlpt, nạp lại schema -> roles -> seed)
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// thư mục kết quả chỉ có ở máy phát triển: thiếu thì bỏ qua
const safeWrite = (f, ...a) => { try { fs.writeFileSync(f, ...a); } catch (e) { if (e.code !== 'ENOENT') throw e; } };

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../.pgdata');
const readyFile = path.resolve(here, '../../_work/DB_READY');
const PORT = 5544, DB = 'qlpt';
const reset = process.argv.includes('--reset');
const fresh = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));

const server = new EmbeddedPostgres({
  databaseDir: dataDir, user: 'postgres', password: 'postgres', port: PORT, persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {}, onError: (e) => { if (String(e).match(/FATAL|PANIC/)) console.error(String(e)); },
});
if (fresh) await server.initialise();
await server.start();

const admin = new pg.Client({ host: '127.0.0.1', port: PORT, user: 'postgres', password: 'postgres', database: 'postgres' });
await admin.connect();
const exists = (await admin.query('select 1 from pg_database where datname=$1', [DB])).rowCount > 0;
let load = false;
if (exists && reset) { await admin.query(`drop database ${DB} with (force)`); }
if (!exists || reset) { await admin.query(`create database ${DB}`); load = true; }
await admin.end();

if (load) {
  const c = new pg.Client({ host: '127.0.0.1', port: PORT, user: 'postgres', password: 'postgres', database: DB });
  await c.connect();
  for (const f of ['schema.sql', 'roles.sql', 'seed.sql']) {
    process.stdout.write(`nạp ${f} ... `);
    await c.query(fs.readFileSync(path.join(here, f), 'utf8'));
    console.log('ok');
  }
  await c.end();
}
const url = `postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`;
safeWrite(readyFile, `DATABASE_URL=${url}\n`);
console.log('SẴN SÀNG ' + url);
const stop = async () => { try { fs.rmSync(readyFile, { force: true }); await server.stop(); } finally { process.exit(0); } };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
