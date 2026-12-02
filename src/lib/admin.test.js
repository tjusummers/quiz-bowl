import { describe, expect, it } from 'vitest';
import { friendlyAdminError, summarizeProgress } from './admin.js';

describe('summarizeProgress', () => {
  it('handles no progress', () => {
    const s = summarizeProgress(null);
    expect(s).toMatchObject({ lessonsStudied: 0, quizRounds: 0, bestScore: null, accuracy: null, lastActive: null });
  });

  it('adds up lessons, rounds and questions', () => {
    const s = summarizeProgress({
      lessons: { 'science/cells': { lastAt: 100 }, 'math/primes': { lastAt: 300 } },
      quizzes: [
        { at: 200, points: 40 },
        { at: 400, points: 75 },
      ],
      questions: {
        q1: { attempts: 3, correct: 2, box: 5, lastSeen: 250 },
        q2: { attempts: 1, correct: 0, box: 0, lastSeen: 150 },
      },
    });
    expect(s.lessonsStudied).toBe(2);
    expect(s.quizRounds).toBe(2);
    expect(s.bestScore).toBe(75);
    expect(s.accuracy).toBe(0.5);
    expect(s.mastered).toBe(1);
    expect(s.lastActive).toBe(400);
    expect(s.recentRounds[0].at).toBe(400);
  });

  it('ignores junk entries', () => {
    const s = summarizeProgress({ questions: { a: null, b: { attempts: 'x' } }, quizzes: [null, { points: 'nope' }] });
    expect(s.quizRounds).toBe(1);
    expect(s.bestScore).toBe(0);
    expect(s.accuracy).toBeNull();
  });
});

describe('friendlyAdminError', () => {
  it('explains common failures', () => {
    expect(friendlyAdminError({ message: 'not allowed: admins only' })).toMatch(/not an admin/);
    expect(friendlyAdminError({ message: 'Could not find the function public.admin_list_students' })).toMatch(/admin\.sql/);
  });
});
