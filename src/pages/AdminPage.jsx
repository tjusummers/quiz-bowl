import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import {
  deleteStudent,
  friendlyAdminError,
  listStudents,
  setStudentDisabled,
  setStudentPassword,
  summarizeProgress,
} from '../lib/admin.js';
import { MIN_PASSWORD, passwordError } from '../lib/account.js';
import '../components/quiz.css';
import '../components/admin.css';

const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const day = (t) => (t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '–');

export default function AdminPage() {
  const auth = useAuth();
  if (auth.status === 'disabled') {
    return <AdminNotice>Accounts are not set up on this site yet, so there are no students to manage.</AdminNotice>;
  }
  if (auth.status === 'loading') return <AdminNotice>Checking your account…</AdminNotice>;
  if (auth.status === 'signedOut') {
    return (
      <AdminNotice>
        <Link to="/account">Sign in</Link> with an admin account to manage students.
      </AdminNotice>
    );
  }
  // Non-admins are stopped by the database too; this just avoids a confusing page.
  if (!auth.user.isAdmin) {
    return <AdminNotice>This page is for the site owner. Your account is not an admin.</AdminNotice>;
  }
  return <StudentAdmin me={auth.user} />;
}

function AdminNotice({ children }) {
  return (
    <div className="admin-page">
      <h1>Admin</h1>
      <p className="notice">{children}</p>
    </div>
  );
}

function StudentAdmin({ me }) {
  const [students, setStudents] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [flash, setFlash] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const rows = await listStudents();
      setStudents(rows.map((r) => ({ ...r, summary: summarizeProgress(r.progress) })));
    } catch (err) {
      setError(friendlyAdminError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (students ?? []).filter((s) => !q || s.username.includes(q));
  }, [students, query]);

  const selected = students?.find((s) => s.id === openId) ?? null;

  function done(message) {
    setFlash(message);
    load();
  }

  return (
    <div className="admin-page">
      <h1>Manage students</h1>
      <p className="accept">
        Only admins can see this page. Click a username to see that student’s progress below, reset their password,
        turn their account off, or delete it.
      </p>

      <div className="admin-toolbar">
        <input
          type="search"
          placeholder="Search usernames"
          aria-label="Search usernames"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="secondary" onClick={load}>Refresh</button>
        {students && <span className="accept">{students.length} accounts</span>}
      </div>

      {flash && <p className="admin-flash" role="status">{flash}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!students && !error && <p className="sync-status">Loading students…</p>}

      {students && (
        <div className="table-wrap">
          <table className="progress-table admin-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Joined</th>
                <th>Last active</th>
                <th>Lessons</th>
                <th>Quiz rounds</th>
                <th>Best score</th>
                <th>Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7}>{query ? 'No usernames match.' : 'No accounts yet.'}</td>
                </tr>
              )}
              {shown.map((s) => (
                <StudentRow
                  key={s.id}
                  student={s}
                  open={openId === s.id}
                  onToggle={() => {
                    setFlash('');
                    setOpenId(openId === s.id ? null : s.id);
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <StudentDetail
          key={selected.id}
          student={selected}
          isMe={selected.id === me.id}
          onDone={done}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

function StudentRow({ student: s, open, onToggle }) {
  const { summary } = s;
  const lastActive = Math.max(summary.lastActive ?? 0, s.last_sign_in_at ? Date.parse(s.last_sign_in_at) : 0);
  return (
    <tr className={[s.disabled && 'is-disabled', open && 'is-open'].filter(Boolean).join(' ') || undefined}>
        <td>
          <button type="button" className="linklike" aria-expanded={open} onClick={onToggle}>
            {s.username}
          </button>
          {s.is_admin && <span className="tag">admin</span>}
          {s.disabled && <span className="tag tag-off">off</span>}
        </td>
        <td>{day(s.created_at)}</td>
        <td>{day(lastActive)}</td>
        <td>{summary.lessonsStudied}</td>
        <td>{summary.quizRounds}</td>
        <td>{summary.bestScore ?? '–'}</td>
        <td>{pct(summary.accuracy)}</td>
    </tr>
  );
}

function StudentDetail({ student: s, isMe, onDone, onClose }) {
  const { summary } = s;
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  return (
    <section className="admin-detail" ref={ref} aria-label={`${s.username} details`}>
      <div className="admin-detail-head">
        <h2>{s.username}</h2>
        <button type="button" className="secondary" onClick={onClose}>Close</button>
      </div>
      <div className="stat-tiles">
        <Tile value={summary.lessonsStudied} label="Lessons studied" />
        <Tile value={summary.quizRounds} label="Quiz rounds" />
        <Tile value={summary.bestScore ?? '–'} label="Best quiz score" />
        <Tile value={summary.questionsSeen} label="Questions seen" />
        <Tile value={pct(summary.accuracy)} label="Answered right" />
        <Tile value={summary.mastered} label="Mastered" />
      </div>

      {summary.recentRounds.length > 0 && (
        <>
          <h3>Recent quiz rounds</h3>
          <div className="table-wrap">
            <table className="progress-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Score</th>
                  <th>Powers</th>
                  <th>Tens</th>
                  <th>Negs</th>
                  <th>Missed</th>
                </tr>
              </thead>
              <tbody>
                {summary.recentRounds.map((r, i) => (
                  <tr key={`${r.at}-${i}`}>
                    <td>{day(r.at)}</td>
                    <td>
                      <strong>{r.points}</strong> {r.total != null && <span className="accept">({r.total} q)</span>}
                    </td>
                    <td>{r.power ?? '–'}</td>
                    <td>{r.correct ?? '–'}</td>
                    <td>{r.neg ?? '–'}</td>
                    <td>{r.missed ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h3>Account</h3>
      <p className="accept">
        Last signed in: {day(s.last_sign_in_at)}. Progress last saved: {day(s.progress_updated_at)}.
      </p>
      <ResetPassword student={s} onDone={onDone} />
      {isMe ? (
        <p className="accept">This is your own account, so it can’t be turned off or deleted here.</p>
      ) : (
        <div className="admin-actions">
          <ToggleDisabled student={s} onDone={onDone} />
          {!s.is_admin && <DeleteStudent student={s} onDone={onDone} />}
        </div>
      )}
    </section>
  );
}

function Tile({ value, label }) {
  return (
    <div className="stat-tile">
      <span className="value">{value}</span>
      <span className="label">{label}</span>
    </div>
  );
}

function useAction(onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(fn, message) {
    setBusy(true);
    setError('');
    try {
      await fn();
      onDone(message);
    } catch (err) {
      setError(friendlyAdminError(err));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

function ResetPassword({ student: s, onDone }) {
  const [password, setPassword] = useState('');
  const { busy, error, setError, run } = useAction(onDone);

  function submit(e) {
    e.preventDefault();
    const problem = passwordError(password);
    if (problem) {
      setError(problem);
      return;
    }
    run(
      () => setStudentPassword(s.id, password),
      `New password set for ${s.username}. They were signed out everywhere and can sign in with the new password.`,
    );
  }

  return (
    <form className="admin-reset" onSubmit={submit}>
      <label>
        New password for {s.username}
        <input
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder={`At least ${MIN_PASSWORD} characters`}
        />
      </label>
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Set password'}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}

function ToggleDisabled({ student: s, onDone }) {
  const { busy, error, run } = useAction(onDone);
  const turnOff = !s.disabled;
  return (
    <>
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={() =>
          run(
            () => setStudentDisabled(s.id, turnOff),
            turnOff
              ? `${s.username} can no longer sign in. Their progress is kept; turn the account back on any time.`
              : `${s.username} can sign in again.`,
          )
        }
      >
        {turnOff ? 'Turn off sign-in' : 'Turn sign-in back on'}
      </button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}

function DeleteStudent({ student: s, onDone }) {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const { busy, error, run } = useAction(onDone);

  if (!confirming) {
    return (
      <button type="button" className="secondary" onClick={() => setConfirming(true)}>
        Delete account
      </button>
    );
  }
  return (
    <div className="admin-delete">
      <label>
        <span>
          This deletes {s.username} and all their progress, and can’t be undone. Type <strong>{s.username}</strong> to confirm.
        </span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
      </label>
      <button
        type="button"
        className="danger"
        disabled={busy || typed.trim().toLowerCase() !== s.username}
        onClick={() => run(() => deleteStudent(s.id), `Deleted ${s.username} and their progress.`)}
      >
        {busy ? 'Deleting…' : 'Delete forever'}
      </button>
      <button type="button" className="secondary" onClick={() => setConfirming(false)}>Cancel</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
