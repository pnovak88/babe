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
const app = express();
app.disable('x-powered-by');
app.use('/api', express.json({ limit: '8kb' }));
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const list = db.prepare('SELECT id, activity, at FROM entries ORDER BY at DESC, id DESC');
const insert = db.prepare('INSERT INTO entries (activity, at) VALUES (?, ?) RETURNING id, activity, at');
const update = db.prepare('UPDATE entries SET activity = ?, at = ? WHERE id = ? RETURNING id, activity, at');
const remove = db.prepare('DELETE FROM entries WHERE id = ?');

function parseEntry(body: unknown, allowCurrentTime: boolean) {
  if (typeof body !== 'object' || body === null || !('activity' in body)) return;
  const activity = activities.find(item => item.id === body.activity);
  const now = Date.now();
  const at = 'at' in body ? body.at : allowCurrentTime ? now : undefined;
  if (!activity || typeof at !== 'number' || !Number.isSafeInteger(at) || at < 0 || at > now) return;
  return { activity: activity.id, at };
}

app.get('/api/entries', (_req, res) => res.json(list.all()));
app.post('/api/entries', (req, res) => {
  const entry = parseEntry(req.body, true);
  if (!entry) return res.status(400).json({ error: 'Vyberte platný úkon a čas v minulosti nebo právě teď.' });
  res.status(201).json(insert.get(entry.activity, entry.at));
});
app.put('/api/entries/:id', (req, res) => {
  const entry = parseEntry(req.body, false);
  if (!entry) return res.status(400).json({ error: 'Vyberte platný úkon a čas v minulosti nebo právě teď.' });
  const result = update.get(entry.activity, entry.at, Number(req.params.id));
  if (!result) return res.status(404).json({ error: 'Záznam už neexistuje.' });
  res.json(result);
});
app.delete('/api/entries/:id', (req, res) => {
  if (!remove.run(Number(req.params.id)).changes) return res.status(404).json({ error: 'Záznam už neexistuje.' });
  res.status(204).end();
});
app.use(express.static(resolve('dist')));
app.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => console.log('Deníček běží na portu ' + (process.env.PORT ?? 8080)));
