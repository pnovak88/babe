import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { activities, type Activity, type Entry } from './activities.ts';
import { getLocale, initialLanguage, languageKey, type Language, type Locale, type MessageKey } from './i18n.ts';
import './style.css';

const DAY = 86_400_000;
const localDateTime = (at: number) => {
  const local = new Date(at);
  return new Date(at - local.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const theme = (activity: Activity) => ({
  '--accent': activity.color, '--tint': activity.tint,
}) as CSSProperties;
const elapsed = (milliseconds: number) => {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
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
    throw new RequestError(response.status === 400 ? 'invalidEntry' : response.status === 404 ? 'missingEntry' : 'connectionError');
  }
  return response.status === 204 ? undefined as T : response.json();
}

class RequestError extends Error {
  constructor(readonly key: MessageKey) {
    super(key);
  }
}

const errorKey = (failure: unknown): MessageKey =>
  failure instanceof RequestError ? failure.key : 'connectionError';

const pages = [
  { id: 'prehled', label: 'overview', title: 'overviewTitle', description: 'overviewDescription', icon: '⌂' },
  { id: 'grafy', label: 'charts', title: 'charts', description: 'chartsDescription', icon: '▥' },
  { id: 'zaznamy', label: 'records', title: 'records', description: 'recordsDescription', icon: '☷' },
] as const;
const currentPage = () => pages.find(page => '#' + page.id === location.hash)?.id ?? 'prehled';

function App() {
  const [page, setPage] = useState(currentPage);
  const [language, setLanguage] = useState(initialLanguage);
  const locale = getLocale(language);
  const { messages: t, dateTime } = locale;
  const activePage = pages.find(item => item.id === page)!;

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t.brand;
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      // The selected language still applies to this page when storage is unavailable.
    }
  }, [language, t.brand]);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState<MessageKey | ''>('');
  const [notice, setNotice] = useState<MessageKey | ''>('');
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
      setError(errorKey(failure));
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

  async function mutate(action: () => Promise<void>, message: MessageKey) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNow(Date.now());
      setNotice(message);
    } catch (failure) {
      setError(errorKey(failure));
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
    }, id ? 'changesSaved' : 'activitySaved');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    const at = editor.original !== undefined && editor.time === localDateTime(editor.original)
      ? editor.original : new Date(editor.time).getTime();
    if (!Number.isFinite(at)) {
      setError('invalidDateTime');
      return;
    }
    void save(editor.activity, at, editor.id);
  }

  return <>
    <header className="top"><div className="shell header">
      <a className="brand" href="#prehled"><span className="brand-icon" aria-hidden="true">♥</span> {t.brand}</a>
      <nav aria-label={t.navigation}>{pages.map(item =>
        <a key={item.id} href={'#' + item.id} aria-current={page === item.id ? 'page' : undefined}>
          <span aria-hidden="true">{item.icon}</span> {t[item.label]}
        </a>
      )}</nav>
      <LanguagePicker locale={locale} onChange={setLanguage} />
    </div></header>
    <main className="shell">
      <div className="intro">
        <h1>{t[activePage.title]}</h1>
        <p>{t[activePage.description]}</p>
      </div>
      {notice && <p className="notice" role="status">{t[notice]}</p>}
      {error && <p className="error" role="alert">{t[error]} {!entries && <button onClick={load}>{t.retry}</button>}</p>}
      {!entries && !error && <p role="status">{t.loading}</p>}
      {page === 'prehled' && <div className="grid">
        {activities.map(activity => <Timeline locale={locale} key={activity.id} activity={activity}
          entries={(entries ?? []).filter(entry => entry.activity === activity.id && entry.at >= now - DAY && entry.at <= now)}
          loading={!entries} now={now} disabled={busy || !entries}
          onNow={() => void save(activity.id)}
          onPick={() => setEditor({ activity: activity.id, time: localDateTime(Date.now()) })} />)}
      </div>}
      {page === 'grafy' && entries && <Charts locale={locale} entries={entries} now={now} />}
      {page === 'zaznamy' && entries && <section className="panel" aria-label={t.savedRecords}>
        {entries.length === 0 && <p className="muted">{t.noRecords}</p>}
        <ul className="records">{entries.slice(0, limit).map(entry => {
          const activity = activities.find(item => item.id === entry.activity);
          if (!activity) return null;
          return <li key={entry.id} className="record" style={theme(activity)}>
            <span className="tile" aria-hidden="true">{activity.icon}</span>
            <div className="record-label"><strong>{activity.label[language]}</strong><time dateTime={new Date(entry.at).toISOString()}>{dateTime(entry.at)}</time></div>
            <div className="actions">
              <button disabled={busy} onClick={() => setEditor({ id: entry.id, activity: entry.activity, original: entry.at, time: localDateTime(entry.at) })}>{t.edit}</button>
              <button className="danger-text" disabled={busy} onClick={() => setDeleting(entry)}>{t.delete}</button>
            </div>
          </li>;
        })}</ul>
        {entries.length > limit && <button onClick={() => setLimit(limit + 30)}>{t.showMore}</button>}
      </section>}
    </main>
    {editor && <Modal onClose={() => !busy && setEditor(undefined)}>
      <h2 id="modal-heading">{editor.id ? t.editRecord : t.enterActivityTime}</h2>
      <form onSubmit={submit}>
        <label>{t.activity}<select value={editor.activity} onChange={event => {
          const activity = activities.find(item => item.id === event.target.value);
          if (activity) setEditor({ ...editor, activity: activity.id });
        }}>{activities.map(item => <option key={item.id} value={item.id}>{item.label[language]}</option>)}</select></label>
        <label>{t.dateAndTime}<input type="datetime-local" required max={localDateTime(Date.now())}
          value={editor.time} onChange={event => setEditor({ ...editor, time: event.target.value })} /></label>
        {error && <p className="error" role="alert">{t[error]}</p>}
        <div className="actions"><button type="button" disabled={busy} onClick={() => setEditor(undefined)}>{t.cancel}</button>
          <button className="primary" disabled={busy}>{t.save}</button></div>
      </form>
    </Modal>}
    {deleting && <Modal onClose={() => !busy && setDeleting(undefined)}>
      <h2 id="modal-heading">{t.deleteRecord}</h2>
      <p>{activities.find(item => item.id === deleting.activity)?.label[language]} · {dateTime(deleting.at)}</p>
      {error && <p className="error" role="alert">{t[error]}</p>}
      <div className="actions"><button disabled={busy} onClick={() => setDeleting(undefined)}>{t.cancel}</button>
        <button className="danger" disabled={busy} onClick={() => void mutate(async () => {
          await request('/' + deleting.id, 'DELETE');
          setEntries(previous => previous?.filter(entry => entry.id !== deleting.id) ?? []);
          setDeleting(undefined);
        }, 'recordDeleted')}>{t.delete}</button></div>
    </Modal>}
  </>;
}

const languageNames = { cs: 'Čeština', en: 'English' } satisfies Record<Language, string>;
const languages = Object.keys(languageNames) as Language[];

function LanguagePicker({ locale, onChange }: { locale: Locale; onChange: (language: Language) => void }) {
  const { language, messages } = locale;
  const pickerRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeOutside = (event: Event) => {
      const picker = pickerRef.current;
      if (picker?.open && event.target instanceof Node && !picker.contains(event.target)) {
        picker.open = false;
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, []);

  return <details className="language" ref={pickerRef}
    onKeyDown={event => {
      if (event.key === 'Escape' && event.currentTarget.open) {
        event.preventDefault();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
    <summary aria-label={messages.language + ' (' + languageNames[language] + ')'}>
      <Flag language={language} />
    </summary>
    <div className="language-options" role="group" aria-label={messages.language}>
      {languages.map(option => <button type="button" key={option} lang={option} aria-label={languageNames[option]}
        aria-pressed={option === language} onClick={() => {
          onChange(option);
          const picker = pickerRef.current;
          if (picker) {
            picker.open = false;
            picker.querySelector('summary')?.focus();
          }
        }}>
        <Flag language={option} />
      </button>)}
    </div>
  </details>;
}

function Flag({ language }: { language: Language }) {
  return <svg viewBox="0 0 30 20" aria-hidden="true" focusable="false">
    {language === 'cs' ? <>
      <path fill="#fff" d="M0 0h30v20H0z" />
      <path fill="#d7141a" d="M0 10h30v10H0z" />
      <path fill="#11457e" d="M0 0l15 10L0 20z" />
    </> : <>
      <path fill="#012169" d="M0 0h30v20H0z" />
      <path stroke="#fff" strokeWidth="4" d="m0 0 30 20M30 0 0 20" />
      <path fill="#c8102e" d="M0 0v1l15 10V10zm30 0h-2L14 10h2zM0 20h2l14-10h-2zm30 0v-1L15 9v1z" />
      <path stroke="#fff" strokeWidth="6" d="M15 0v20M0 10h30" />
      <path stroke="#c8102e" strokeWidth="3.5" d="M15 0v20M0 10h30" />
    </>}
  </svg>;
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return <dialog aria-labelledby="modal-heading" ref={element => { if (element && !element.open) element.showModal(); }}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    {children}
  </dialog>;
}

type TimelineProps = { locale: Locale; activity: Activity; entries: Entry[] } & (
  { day: string } |
  { loading: boolean; now: number; disabled: boolean; onNow: () => void; onPick: () => void }
);

function Timeline(props: TimelineProps) {
  const { activity, entries, locale } = props;
  const { language, messages: t, formatDay, formatTime } = locale;
  const last = entries[0];
  const groups = new Map<string, { entry: Entry; previous?: Entry }[]>();
  entries.forEach((entry, index) => {
    const day = localDateTime(entry.at).slice(0, 10);
    const group = groups.get(day) ?? [];
    group.push({ entry, previous: entries[index + 1] });
    groups.set(day, group);
  });

  return <section className="panel timeline" style={theme(activity)}>
    <div className="card-title"><span className="tile" aria-hidden="true">{activity.icon}</span><h2>{activity.label[language]}</h2></div>
    {'day' in props ? <p className="timeline-range">00:00–23:59</p> : <>
      <div className="last"><span>{t.sinceLast}</span>
        <strong>{last ? props.now - last.at < 60_000 ? t.justNow : elapsed(props.now - last.at) : '—'}</strong>
        {last && <time dateTime={new Date(last.at).toISOString()}>{formatTime(last.at)}</time>}
      </div>
      <div className="actions quick">
        <button className="primary" disabled={props.disabled} onClick={props.onNow}>＋ {t.logNow}</button>
        <button disabled={props.disabled} onClick={props.onPick}>{t.enterTime}</button>
      </div>
    </>}
    <h3>{t.timeline}</h3>
    {entries.length ? <div className="event-groups">{[...groups].map(([day, group]) =>
      <div key={day} className="event-group">
        <h4><time dateTime={day}>{formatDay(day)}</time></h4>
        <ol className="events">{group.map(({ entry, previous }) => <li key={entry.id}>
          <time dateTime={new Date(entry.at).toISOString()}>{formatTime(entry.at)}</time>
          {previous && <span>{t.after} {entry.at - previous.at < 60_000 ? t.lessThanMinute : elapsed(entry.at - previous.at)}</span>}
        </li>)}</ol>
      </div>
    )}</div> : <p className="muted">{'day' in props ? t.noRecordsForDay :
      props.loading ? '—' : t.noRecentRecords}</p>}
  </section>;
}

function Charts({ entries, now, locale }: { entries: Entry[]; now: number; locale: Locale }) {
  const { language, messages: t, formatDay } = locale;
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
    <section className="panel filters" aria-label={t.chartPeriod}>
      <label>{t.from}<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label>
      <label>{t.to}<input type="date" value={end} onChange={event => setEnd(event.target.value)} /></label>
    </section>
    {!valid ? <p role="alert">{t.invalidRange}</p> :
      <div className="grid">{activities.map(activity => <section key={activity.id} className="panel chart" style={theme(activity)}>
        <div className="card-title"><span className="tile" aria-hidden="true">{activity.icon}</span><h2>{activity.label[language]}</h2></div>
        {days.some(day => counts.get(day)?.has(activity.id)) ? <>
          <p className="muted">{t.chartDays}</p>
          <ul className="bars">{days.map(day => {
            const records = counts.get(day)?.get(activity.id) ?? [];
            return <li key={day}><details>
              <summary>
                <span className="chart-toggle" aria-hidden="true">▸</span>
                <time dateTime={day}>{formatDay(day)}</time>
                <span className="track" aria-hidden="true"><span className="bar" style={{ width: records.length / peak * 100 + '%' }} /></span>
                <strong>{records.length}</strong>
              </summary>
              <Timeline locale={locale} activity={activity} entries={records} day={day} />
            </details></li>;
          })}</ul>
        </> : <p className="muted">{t.noRecordsForPeriod}</p>}
      </section>)}</div>}
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
