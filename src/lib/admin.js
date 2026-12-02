// Admin tools for the site owner (and any teachers they make admins).
// Every call goes to a database function in supabase/admin.sql that checks the
// caller is an admin, so a student who calls these just gets "not allowed".
import { supabase } from './supabase.js';
import { normalizeProgress } from './progress.js';
import { MASTERED_BOX } from './srs.js';

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

/** True when the signed-in user is an admin. False if admin.sql was never run. */
export async function checkIsAdmin() {
  try {
    return (await rpc('is_admin')) === true;
  } catch {
    return false;
  }
}

export const listStudents = () => rpc('admin_list_students');
export const setStudentPassword = (id, password) => rpc('admin_set_password', { target: id, new_password: password });
export const setStudentDisabled = (id, disabled) => rpc('admin_set_disabled', { target: id, disabled });
export const deleteStudent = (id) => rpc('admin_delete_student', { target: id });

const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

/** Headline numbers from one student's saved progress. Tolerates missing or odd data. */
export function summarizeProgress(data) {
  const p = normalizeProgress(data);
  const entries = Object.values(p.questions).filter((e) => e && typeof e === 'object');
  const attempts = entries.reduce((n, e) => n + num(e.attempts), 0);
  const correct = entries.reduce((n, e) => n + num(e.correct), 0);
  const rounds = p.quizzes.filter((r) => r && typeof r === 'object');
  const lessonTimes = Object.values(p.lessons).map((l) => num(l?.lastAt));
  const roundTimes = rounds.map((r) => num(r.at));
  const questionTimes = entries.map((e) => num(e.lastSeen));
  const lastActive = Math.max(0, ...lessonTimes, ...roundTimes, ...questionTimes);
  return {
    lessonsStudied: Object.keys(p.lessons).length,
    quizRounds: rounds.length,
    bestScore: rounds.length ? Math.max(...rounds.map((r) => num(r.points))) : null,
    questionsSeen: entries.length,
    accuracy: attempts ? correct / attempts : null,
    mastered: entries.filter((e) => num(e.box) >= MASTERED_BOX).length,
    lastActive: lastActive || null,
    recentRounds: [...rounds].sort((a, b) => num(b.at) - num(a.at)).slice(0, 10),
  };
}

/** Turns database errors into plain words for the admin page. */
export function friendlyAdminError(error) {
  const msg = String(error?.message ?? error ?? '');
  if (/not allowed|permission denied/i.test(msg)) return 'Your account is not an admin.';
  if (/could not find the function|does not exist/i.test(msg)) {
    return 'The admin tools are not installed in the database yet. Run supabase/admin.sql (see docs/ADMIN.md).';
  }
  if (/fetch|network/i.test(msg)) return 'Could not reach the server. Check your internet connection.';
  return msg || 'Something went wrong. Try again.';
}
