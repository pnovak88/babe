import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { activities, type Activity, type Entry } from './activities.ts';
import './style.css';

const DAY = 86_400_000;
const dateFormat = new Intl.DateTimeFormat('cs', { dateStyle: 'medium' });
const timeFormat = new Intl.DateTimeFormat('cs', { hour: '2-digit', minute: '2-digit' });
const dateTime = (at: number) => dateFormat.format(at) + ' · ' + timeFormat.format(at);
const localDateTime = (at: number) => {
  const local = new Date(at);
  return new Date(at - local.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const theme = (activity: Activity) => ({
  '--accent': activity.color, '--tint': activity.tint,
}) as CSSProperties;
const elapsed = (milliseconds: number) => {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  if (minutes === 0) return 'Právě teď';
  const hours = Math.floor(minutes / 60);
  return hours ? hours + ' h ' + minutes % 60 + ' min' : minutes + ' min';
};

async function request<T>(path = '', method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api/entries' + path, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error ?? 'Spojení se serverem se nezdařilo.');
  }
  return response.status === 204 ? undefined as T : response.json();
}

const pages = [
  { id: 'prehled', label: 'Přehled', icon: '⌂' },
  { id: 'grafy', label: 'Grafy', icon: '▥' },
  { id: 'zaznamy', label: 'Záznamy', icon: '☷' },
];
const currentPage = () => pages.find(page => '#' + page.id === location.hash)?.id ?? 'prehled';

function App() {
  const [page, setPage] = useState(currentPage);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<{ activity: Activity['id']; id?: number; original?: number; time: string }>();
  const [deleting, setDeleting] = useState<Entry>();
  const [limit, setLimit] = useState(30);

  async function load() {
    setError('');
    try {
      setEntries(await request<Entry[]>());
      setNow(Date.now());
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    const navigate = () => {
      setPage(currentPage());
      setEditor(undefined);
      setDeleting(undefined);
    };
    window.addEventListener('hashchange', navigate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('hashchange', navigate);
    };
  }, []);

  async function mutate(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNow(Date.now());
      setNotice(message);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(activity: Activity['id'], at?: number, id?: number) {
    await mutate(async () => {
      const saved = await request<Entry>(id ? '/' + id : '', id ? 'PUT' : 'POST', { activity, at });
      setEntries(previous => [...(previous ?? []).filter(entry => entry.id !== saved.id), saved]
        .sort((a, b) => b.at - a.at || b.id - a.id));
      setEditor(undefined);
    }, id ? 'Změny byly uloženy.' : 'Úkon byl zaznamenán.');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    const at = editor.original !== undefined && editor.time === localDateTime(editor.original)
      ? editor.original : new Date(editor.time).getTime();
    if (!Number.isFinite(at)) {
      setError('Zadejte platné datum a čas.');
      return;
    }
    void save(editor.activity, at, editor.id);
  }

  return <>
    <header className="top"><div className="shell header">
      <a className="brand" href="#prehled"><span className="brand-icon" aria-hidden="true">♥</span> Deníček miminka</a>
      <nav aria-label="Hlavní navigace">{pages.map(item =>
        <a key={item.id} href={'#' + item.id} aria-current={page === item.id ? 'page' : undefined}>
          <span aria-hidden="true">{item.icon}</span> {item.label}
        </a>
      )}</nav>
    </div></header>
    <main className="shell">
      <div className="intro">
        <h1>{page === 'prehled' ? 'Přehled péče' : page === 'grafy' ? 'Grafy' : 'Záznamy'}</h1>
        <p>{page === 'prehled' ? 'Krmení a přebalení za posledních 24 hodin.' :
          page === 'grafy' ? 'Počet úkonů podle dne ve vybraném období.' : 'Procházejte a upravujte uložené úkony.'}</p>
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error} {!entries && <button onClick={load}>Zkusit znovu</button>}</p>}
      {!entries && !error && <p role="status">Načítám záznamy…</p>}
      {page === 'prehled' && <div className="grid">
        {activities.map(activity => <Timeline key={activity.id} activity={activity}
          entries={(entries ?? []).filter(entry => entry.activity === activity.id && entry.at >= now - DAY && entry.at <= now)}
          loading={!entries} now={now} disabled={busy || !entries}
          onNow={() => void save(activity.id)}
          onPick={() => setEditor({ activity: activity.id, time: localDateTime(Date.now()) })} />)}
      </div>}
      {page === 'grafy' && entries && <Charts entries={entries} now={now} />}
      {page === 'zaznamy' && entries && <section className="panel" aria-label="Uložené záznamy">
        {entries.length === 0 && <p className="muted">Zatím tu nejsou žádné záznamy.</p>}
        <ul className="records">{entries.slice(0, limit).map(entry => {
          const activity = activities.find(item => item.id === entry.activity);
          if (!activity) return null;
          return <li key={entry.id} className="record" style={theme(activity)}>
            <span className="tile" aria-hidden="true">{activity.icon}</span>
            <div className="record-label"><strong>{activity.label}</strong><time dateTime={new Date(entry.at).toISOString()}>{dateTime(entry.at)}</time></div>
            <div className="actions">
              <button disabled={busy} onClick={() => setEditor({ id: entry.id, activity: entry.activity, original: entry.at, time: localDateTime(entry.at) })}>Upravit</button>
              <button className="danger-text" disabled={busy} onClick={() => setDeleting(entry)}>Smazat</button>
            </div>
          </li>;
        })}</ul>
        {entries.length > limit && <button onClick={() => setLimit(limit + 30)}>Zobrazit další</button>}
      </section>}
    </main>
    {editor && <Modal onClose={() => !busy && setEditor(undefined)}>
      <h2>{editor.id ? 'Upravit záznam' : 'Zadat čas úkonu'}</h2>
      <form onSubmit={submit}>
        <label>Úkon<select value={editor.activity} onChange={event => {
          const activity = activities.find(item => item.id === event.target.value);
          if (activity) setEditor({ ...editor, activity: activity.id });
        }}>{activities.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label>Datum a čas<input type="datetime-local" required max={localDateTime(Date.now())}
          value={editor.time} onChange={event => setEditor({ ...editor, time: event.target.value })} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button type="button" disabled={busy} onClick={() => setEditor(undefined)}>Zrušit</button>
          <button className="primary" disabled={busy}>Uložit</button></div>
      </form>
    </Modal>}
    {deleting && <Modal onClose={() => !busy && setDeleting(undefined)}>
      <h2>Smazat záznam?</h2>
      <p>{activities.find(item => item.id === deleting.activity)?.label} · {dateTime(deleting.at)}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button disabled={busy} onClick={() => setDeleting(undefined)}>Zrušit</button>
        <button className="danger" disabled={busy} onClick={() => void mutate(async () => {
          await request('/' + deleting.id, 'DELETE');
          setEntries(previous => previous?.filter(entry => entry.id !== deleting.id) ?? []);
          setDeleting(undefined);
        }, 'Záznam byl smazán.')}>Smazat</button></div>
    </Modal>}
  </>;
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return <dialog aria-labelledby="modal-heading" ref={element => { if (element && !element.open) element.showModal(); }}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div id="modal-heading" className="sr-only">Správa záznamu</div>{children}
  </dialog>;
}

type TimelineProps = { activity: Activity; entries: Entry[] } & (
  { day: string } |
  { loading: boolean; now: number; disabled: boolean; onNow: () => void; onPick: () => void }
);

function Timeline(props: TimelineProps) {
  const { activity, entries } = props;
  const last = entries[0];
  const groups = new Map<string, { entry: Entry; previous?: Entry }[]>();
  entries.forEach((entry, index) => {
    const day = localDateTime(entry.at).slice(0, 10);
    const group = groups.get(day) ?? [];
    group.push({ entry, previous: entries[index + 1] });
    groups.set(day, group);
  });

  return <section className="panel timeline" style={theme(activity)}>
    <div className="card-title"><span className="tile" aria-hidden="true">{activity.icon}</span><h2>{activity.label}</h2></div>
    {'day' in props ? <p className="timeline-range">00:00–23:59</p> : <>
      <div className="last"><span>Od posledního úkonu</span>
        <strong>{last ? elapsed(props.now - last.at) : '—'}</strong>
        {last && <time dateTime={new Date(last.at).toISOString()}>{timeFormat.format(last.at)}</time>}
      </div>
      <div className="actions quick">
        <button className="primary" disabled={props.disabled} onClick={props.onNow}>＋ Zapsat teď</button>
        <button disabled={props.disabled} onClick={props.onPick}>Zadat čas</button>
      </div>
    </>}
    <h3>Časová osa</h3>
    {entries.length ? <div className="event-groups">{[...groups].map(([day, group]) =>
      <div key={day} className="event-group">
        <h4><time dateTime={day}>{formatDay(day)}</time></h4>
        <ol className="events">{group.map(({ entry, previous }) => <li key={entry.id}>
          <time dateTime={new Date(entry.at).toISOString()}>{timeFormat.format(entry.at)}</time>
          {previous && <span>Po {elapsed(entry.at - previous.at).toLowerCase().replace('právě teď', 'méně než 1 min')}</span>}
        </li>)}</ol>
      </div>
    )}</div> : <p className="muted">{'day' in props ? 'V tento den tu nejsou žádné záznamy.' :
      props.loading ? '—' : 'Za posledních 24 hodin tu nejsou žádné záznamy.'}</p>}
  </section>;
}

const formatDay = (day: string) => dateFormat.format(new Date(day + 'T12:00'));

function Charts({ entries, now }: { entries: Entry[]; now: number }) {
  const today = localDateTime(now).slice(0, 10);
  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 6);
  const [start, setStart] = useState(() => localDateTime(weekAgo.getTime()).slice(0, 10));
  const [end, setEnd] = useState(today);
  const valid = start && end && start <= end;
  const counts = new Map<string, Map<string, Entry[]>>();
  if (valid) for (const entry of entries) {
    const day = localDateTime(entry.at).slice(0, 10);
    if (day < start || day > end) continue;
    const bucket = counts.get(day) ?? new Map<string, Entry[]>();
    const records = bucket.get(entry.activity) ?? [];
    records.push(entry);
    bucket.set(entry.activity, records);
    counts.set(day, bucket);
  }
  const days = [...counts.keys()].sort();
  let peak = 1;
  for (const bucket of counts.values()) for (const records of bucket.values()) peak = Math.max(peak, records.length);
  return <>
    <section className="panel filters" aria-label="Období grafu">
      <label>Od<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label>
      <label>Do<input type="date" value={end} onChange={event => setEnd(event.target.value)} /></label>
    </section>
    {!valid ? <p role="alert">Vyberte platné počáteční a koncové datum.</p> :
      <div className="grid">{activities.map(activity => <section key={activity.id} className="panel chart" style={theme(activity)}>
        <div className="card-title"><span className="tile" aria-hidden="true">{activity.icon}</span><h2>{activity.label}</h2></div>
        {days.some(day => counts.get(day)?.has(activity.id)) ? <>
          <p className="muted">Zobrazeny jsou dny se záznamy.</p>
          <ul className="bars">{days.map(day => {
            const records = counts.get(day)?.get(activity.id) ?? [];
            return <li key={day}><details>
              <summary>
                <span className="chart-toggle" aria-hidden="true">▸</span>
                <time dateTime={day}>{formatDay(day)}</time>
                <span className="track" aria-hidden="true"><span className="bar" style={{ width: records.length / peak * 100 + '%' }} /></span>
                <strong>{records.length}</strong>
              </summary>
              <Timeline activity={activity} entries={records} day={day} />
            </details></li>;
          })}</ul>
        </> : <p className="muted">Ve vybraném období nejsou žádné záznamy.</p>}
      </section>)}</div>}
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
