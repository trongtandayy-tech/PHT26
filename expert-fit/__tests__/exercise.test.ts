import { describe, expect, it } from 'vitest';
import { generateExpertPlan, MUSCLE, type RawProfileInput } from '../lib/expertCalculator';
import { EXERCISES, SESSION_EXERCISES, allocateSets, buildExerciseLibrary, sessionTypeOf } from '../lib/exerciseLibrary';
import { resolveMedia } from '../lib/exerciseMedia';

const base: RawProfileInput = {
  age: 28, sex: 'male', weightKg: 80, heightCm: 180, goal: 'bulk',
  sessionsPerWeek: 4, activityLevel: 'light', experience: 'intermediate',
};
const MUSCLES = new Set<string>(Object.values(MUSCLE));

describe('dữ liệu thư viện bài tập', () => {
  it('id duy nhất; mỗi bài có tên, nhóm cơ hợp lệ, ≥1 ghi chú kỹ thuật', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of EXERCISES) {
      expect(e.name.length, e.id).toBeGreaterThan(2);
      expect(MUSCLES.has(e.muscle), e.id).toBe(true);
      expect(e.cues.length, e.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('mọi id trong các buổi đều tồn tại; Push/Pull/Legs/Upper/Lower/Toàn thân đều có bài', () => {
    const known = new Set(EXERCISES.map((e) => e.id));
    for (const [type, list] of Object.entries(SESSION_EXERCISES)) {
      expect(list.length, type).toBeGreaterThan(0);
      for (const id of list) expect(known.has(id), `${type}:${id}`).toBe(true);
    }
  });

  it('Push chỉ gồm ngực/vai/tay sau; Pull chỉ gồm lưng/vai sau/tay trước; Legs/Lower chỉ chân', () => {
    const muscles = (t: keyof typeof SESSION_EXERCISES) =>
      new Set(SESSION_EXERCISES[t].map((id) => EXERCISES.find((e) => e.id === id)!.muscle));
    const only = (s: Set<string>, allowed: string[]) => [...s].every((m) => allowed.includes(m));
    expect(only(muscles('push'), [MUSCLE.chest, MUSCLE.delts, MUSCLE.triceps])).toBe(true);
    expect(only(muscles('pull'), [MUSCLE.back, MUSCLE.rear, MUSCLE.biceps])).toBe(true);
    for (const t of ['legs', 'lower'] as const) {
      expect(only(muscles(t), [MUSCLE.quads, MUSCLE.hams, MUSCLE.glutes, MUSCLE.calves])).toBe(true);
    }
  });
});

describe('allocateSets', () => {
  it('chia đều, bài đầu nhận phần dư; mỗi bài ∈ [1, 6]', () => {
    expect(allocateSets(7, 2)).toEqual([4, 3]);
    expect(allocateSets(6, 2)).toEqual([3, 3]);
    expect(allocateSets(0, 2)).toEqual([1, 1]);
    expect(allocateSets(99, 2)).toEqual([6, 6]);
    expect(allocateSets(NaN, 3)).toEqual([1, 1, 1]);
    expect(allocateSets(5, 0)).toEqual([]);
  });
});

describe('buildExerciseLibrary', () => {
  it('sessionTypeOf nhận diện tên buổi', () => {
    expect(sessionTypeOf('Upper A')).toBe('upper');
    expect(sessionTypeOf('Push B')).toBe('push');
    expect(sessionTypeOf('Toàn thân C')).toBe('fullbody');
    expect(sessionTypeOf('???')).toBeNull();
  });

  it.each([1, 2, 3, 4, 5, 6, 7])('%i buổi/tuần: có buổi, mỗi bài đủ trường và set trong [1,6]', (n) => {
    const plan = generateExpertPlan({ ...base, sessionsPerWeek: n });
    const sessions = buildExerciseLibrary(plan.training);
    expect(sessions.length).toBeGreaterThan(0);
    for (const s of sessions) {
      expect(s.exercises.length).toBeGreaterThan(0);
      expect(s.totalSets).toBe(s.exercises.reduce((a, e) => a + e.sets, 0));
      for (const e of s.exercises) {
        expect(e.sets, e.id).toBeGreaterThanOrEqual(1);
        expect(e.sets, e.id).toBeLessThanOrEqual(6);
        expect(e.reps).toMatch(/\d/);
        expect(e.rest).toMatch(/giây/);
      }
    }
  });

  it('loại buổi khớp split: 5 buổi ⇒ upper, lower, push, pull, legs', () => {
    const types = buildExerciseLibrary(generateExpertPlan({ ...base, sessionsPerWeek: 5 }).training).map((s) => s.type);
    expect(types).toEqual(['upper', 'lower', 'push', 'pull', 'legs']);
  });

  it('Upper A và Upper B dùng chung một danh sách, ghi rõ appliesTo', () => {
    const s = buildExerciseLibrary(generateExpertPlan({ ...base, sessionsPerWeek: 4 }).training);
    expect(s.map((x) => x.type)).toEqual(['upper', 'lower']);
    expect(s[0].appliesTo).toEqual(['Upper A', 'Upper B']);
  });

  it('volume tuần của mỗi nhóm cơ KHÔNG vượt khoảng mục tiêu theo cấp độ, với mọi cấp độ và split', () => {
    for (const experience of ['beginner', 'intermediate', 'advanced'] as const) {
      for (let n = 1; n <= 6; n++) {
        const { training } = generateExpertPlan({ ...base, experience, sessionsPerWeek: n });
        const [, hi] = training.weeklySetsPerMuscle;
        const sessions = buildExerciseLibrary(training);
        const weekly = new Map<string, number>();
        for (const day of training.days) {
          const s = sessions.find((x) => x.appliesTo.includes(day.name));
          for (const e of s?.exercises ?? []) weekly.set(e.muscle, (weekly.get(e.muscle) ?? 0) + e.sets);
        }
        for (const [muscle, sets] of weekly) {
          expect(sets, `${experience} ${n} buổi ${muscle}`).toBeLessThanOrEqual(hi);
        }
      }
    }
  });

  it('người mới tập nhận ít set hơn người trung cấp (cùng split)', () => {
    const tot = (experience: 'beginner' | 'intermediate') =>
      buildExerciseLibrary(generateExpertPlan({ ...base, experience, sessionsPerWeek: 4 }).training)
        .reduce((a, s) => a + s.totalSets, 0);
    expect(tot('beginner')).toBeLessThan(tot('intermediate'));
  });
});

describe('resolveMedia — chỉ nhúng nguồn an toàn', () => {
  const embed = (id: string) => ({ kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` });
  it('YouTube mọi dạng ⇒ embed nocookie', () => {
    expect(resolveMedia('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual(embed('dQw4w9WgXcQ'));
    expect(resolveMedia('https://youtu.be/dQw4w9WgXcQ?t=5')).toEqual(embed('dQw4w9WgXcQ'));
    expect(resolveMedia('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toEqual(embed('dQw4w9WgXcQ'));
    expect(resolveMedia('https://www.youtube.com/embed/dQw4w9WgXcQ')).toEqual(embed('dQw4w9WgXcQ'));
  });
  it('Vimeo ⇒ player.vimeo.com', () => {
    expect(resolveMedia('https://vimeo.com/123456789')).toEqual({ kind: 'iframe', src: 'https://player.vimeo.com/video/123456789' });
    expect(resolveMedia('https://player.vimeo.com/video/123456789')).toEqual({ kind: 'iframe', src: 'https://player.vimeo.com/video/123456789' });
  });
  it('file video trực tiếp qua https', () => {
    expect(resolveMedia('https://cdn.example.com/v/squat.mp4')).toEqual({ kind: 'video', src: 'https://cdn.example.com/v/squat.mp4' });
    expect(resolveMedia('https://cdn.example.com/v/squat.WEBM')?.kind).toBe('video');
  });
  it.each([
    ['http (không mã hóa)', 'http://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,<script>alert(1)</script>'],
    ['host giả mạo', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'],
    ['host lạ', 'https://evil.example/embed/dQw4w9WgXcQ'],
    ['id YouTube sai độ dài', 'https://www.youtube.com/watch?v=short'],
    ['Vimeo id không phải số', 'https://vimeo.com/abc'],
    ['trang web thường', 'https://example.com/page.html'],
    ['rỗng', ''],
    ['không phải URL', 'không phải url'],
  ])('từ chối: %s', (_l, url) => expect(resolveMedia(url)).toBeNull());
  it('null/undefined ⇒ null', () => {
    expect(resolveMedia(null)).toBeNull();
    expect(resolveMedia(undefined)).toBeNull();
  });
});
