import express from 'express';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { activities } from '../src/activities.ts';

const directory = resolve(process.env.DATA_DIR ?? 'data');
mkdirSync(directory, { recursive: true });
const db = new DatabaseSync(resolve(directory, 'diary.sqlite'));
db.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS entries_at ON entries (at DESC, id DESC);
`);
if (!db.prepare('PRAGMA table_info(entries)').all().some(column => column.name === 'ends_at')) {
  db.exec('ALTER TABLE entries ADD COLUMN ends_at INTEGER');
}
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS entries_one_open_interval
  ON entries (activity) WHERE ends_at = -1;
`);
const app = express();
app.disable('x-powered-by');
app.use('/api', express.json({ limit: '8kb' }));
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// A null database value belongs to a point event. -1 marks an ongoing interval.
const entryFields = 'id, activity, at, NULLIF(ends_at, -1) AS endsAt';
const list = db.prepare(`SELECT ${entryFields} FROM entries ORDER BY at DESC, id DESC`);
const insert = db.prepare(`INSERT INTO entries (activity, at, ends_at) VALUES (?, ?, ?) RETURNING ${entryFields}`);
const update = db.prepare(`UPDATE entries SET activity = ?, at = ?, ends_at = ? WHERE id = ? RETURNING ${entryFields}`);
const remove = db.prepare('DELETE FROM entries WHERE id = ?');
const finish = db.prepare(`UPDATE entries SET ends_at = MAX(at, ?) WHERE id = ? AND ends_at = -1 RETURNING ${entryFields}`);
const overlaps = db.prepare(`
  SELECT 1 FROM entries
  WHERE activity = ? AND id != ? AND ends_at IS NOT NULL AND at < ?
    AND (ends_at = -1 OR ends_at > ?)
  LIMIT 1
`);

function parseEntry(body: unknown, allowCurrentTime: boolean) {
  if (typeof body !== 'object' || body === null || !('activity' in body)) return;
  const activity = activities.find(item => item.id === body.activity);
  const now = Date.now();
  const at = 'at' in body ? body.at : allowCurrentTime ? now : undefined;
  if (!activity || typeof at !== 'number' || !Number.isSafeInteger(at) || at < 0 || at > now) return;
  if (activity.unit === 'time') return { activity: activity.id, at, endsAt: null };
  if (!('endsAt' in body)) return;
  if (body.endsAt === null) return { activity: activity.id, at, endsAt: -1 };
  if (typeof body.endsAt !== 'number' || !Number.isSafeInteger(body.endsAt) || body.endsAt < at || body.endsAt > now) return;
  return { activity: activity.id, at, endsAt: body.endsAt };
}

function hasConflict(entry: NonNullable<ReturnType<typeof parseEntry>>, id = 0) {
  return entry.endsAt !== null && overlaps.get(entry.activity, id,
    entry.endsAt === -1 ? Number.MAX_SAFE_INTEGER : entry.endsAt, entry.at);
}

app.get('/api/entries', (_req, res) => res.json(list.all()));
app.post('/api/entries', (req, res) => {
  const entry = parseEntry(req.body, true);
  if (!entry) return res.status(400).json({ error: 'Vyberte platný úkon a čas v minulosti nebo právě teď.' });
  if (hasConflict(entry)) return res.status(409).json({ error: 'Interval se překrývá s jiným záznamem.' });
  res.status(201).json(insert.get(entry.activity, entry.at, entry.endsAt));
});
app.put('/api/entries/:id', (req, res) => {
  const entry = parseEntry(req.body, false);
  if (!entry) return res.status(400).json({ error: 'Vyberte platný úkon a čas v minulosti nebo právě teď.' });
  const id = Number(req.params.id);
  if (hasConflict(entry, id)) return res.status(409).json({ error: 'Interval se překrývá s jiným záznamem.' });
  const result = update.get(entry.activity, entry.at, entry.endsAt, id);
  if (!result) return res.status(404).json({ error: 'Záznam už neexistuje.' });
  res.json(result);
});
app.post('/api/entries/:id/finish', (req, res) => {
  const result = finish.get(Date.now(), Number(req.params.id));
  if (!result) return res.status(409).json({ error: 'Interval už není otevřený.' });
  res.json(result);
});
app.delete('/api/entries/:id', (req, res) => {
  if (!remove.run(Number(req.params.id)).changes) return res.status(404).json({ error: 'Záznam už neexistuje.' });
  res.status(204).end();
});
app.use(express.static(resolve('dist')));
app.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => console.log('Deníček běží na portu ' + (process.env.PORT ?? 8080)));
