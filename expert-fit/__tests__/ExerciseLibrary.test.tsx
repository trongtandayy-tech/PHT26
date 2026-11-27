import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ExerciseLibrary from '../components/ExerciseLibrary';
import { generateExpertPlan } from '../lib/expertCalculator';
import { EXERCISES } from '../lib/exerciseLibrary';

const training = (sessionsPerWeek: number, experience: 'beginner' | 'advanced' = 'beginner') =>
  generateExpertPlan({
    age: 25, sex: 'male', weightKg: 75, heightCm: 178, goal: 'bulk',
    sessionsPerWeek, activityLevel: 'light', experience,
  }).training;

const html = (props: Parameters<typeof ExerciseLibrary>[0]) => renderToStaticMarkup(<ExerciseLibrary {...props} />);

describe('ExerciseLibrary — giao diện', () => {
  it('có tiêu đề đúng và lưới responsive grid-cols-1 lg:grid-cols-3', () => {
    const out = html({ training: training(5) });
    expect(out).toContain('Thư viện bài tập chi tiết &amp; Video tham khảo');
    expect(out).toContain('grid grid-cols-1 gap-5 lg:grid-cols-3');
  });

  it('5 buổi ⇒ đủ 5 thẻ Upper, Lower, Push, Pull, Legs', () => {
    const out = html({ training: training(5) });
    for (const t of ['Upper — thân trên', 'Lower — thân dưới', 'Push — đẩy', 'Pull — kéo', 'Legs — chân']) {
      expect(out).toContain(t);
    }
  });

  it('mỗi bài hiển thị tên, tag nhóm cơ có màu, Set, Reps, Nghỉ, ghi chú kỹ thuật', () => {
    const out = html({ training: training(4) });
    expect(out).toContain('Bench press (tạ đòn)');
    expect(out).toContain('bg-rose-500/15'); // tag màu Ngực
    expect(out).toContain('bg-sky-500/15'); // tag màu Lưng
    for (const label of ['>Set<', '>Reps<', '>Nghỉ<']) expect(out).toContain(label);
    expect(out).toContain('Ép bả vai về sau và xuống');
    expect(out).toContain('120–180 giây');
  });

  it('tông vàng chủ đạo yellow-400 (#FACC15) cho điểm nhấn', () => {
    const out = html({ training: training(4) });
    expect(out).toContain('border-t-yellow-400');
    expect(out).toContain('text-yellow-400');
    expect(out).not.toContain('amber');
  });

  it('chưa gắn URL ⇒ khung giữ chỗ chỉ rõ id bài và nơi cần thêm URL; không có iframe', () => {
    const out = html({ training: training(4), media: {} });
    expect(out).toContain('Khung video trống');
    expect(out).toContain('EXERCISE_MEDIA[&#x27;bench-press&#x27;]');
    expect(out).toContain('lib/exerciseMedia.ts');
    expect(out).not.toContain('<iframe');
  });

  it('URL YouTube ⇒ iframe nocookie, lazy, có sandbox; URL mp4 ⇒ thẻ video', () => {
    const out = html({
      training: training(4),
      media: {
        'bench-press': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'lat-pulldown': 'https://cdn.example.com/v/pulldown.mp4',
      },
    });
    expect(out).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    expect(out).toContain('loading="lazy"');
    expect(out).toContain('sandbox="allow-scripts allow-same-origin allow-presentation"');
    expect(out).toContain('referrerPolicy="strict-origin-when-cross-origin"');
    expect(out).toContain('<video src="https://cdn.example.com/v/pulldown.mp4"');
    expect(out).toContain('Xem video tham khảo');
  });

  it('URL không an toàn bị từ chối: không có iframe nào trỏ tới host lạ / javascript:', () => {
    const out = html({
      training: training(4),
      media: {
        'bench-press': 'https://evil.example/embed/x',
        'lat-pulldown': 'javascript:alert(1)',
        'back-squat': 'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
    });
    expect(out).not.toContain('<iframe');
    expect(out).not.toContain('evil.example');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('URL không hợp lệ hoặc host không được phép');
  });

  it('mọi bài trong dữ liệu đều có thể gắn media theo id', () => {
    const media = Object.fromEntries(EXERCISES.map((e) => [e.id, 'https://youtu.be/dQw4w9WgXcQ']));
    const out = html({ training: training(5), media });
    expect((out.match(/<iframe/g) ?? []).length).toBeGreaterThanOrEqual(10);
  });

  it('chú thích cách tính set hiển thị bên dưới', () => {
    expect(html({ training: training(4) })).toContain('Nhóm cơ nhỏ (vai, tay, bắp chân) tính ×0.6');
  });
});
