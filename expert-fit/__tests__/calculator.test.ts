import { describe, it, expect } from 'vitest';
import {
  calcBMR,
  calcProtein,
  calcTraining,
  computeConfidence,
  generateExpertPlan,
  sanitizeProfile,
  toNumber,
  CONFIDENCE_GATE,
  type RawProfileInput,
} from '../lib/expertCalculator';

const base: RawProfileInput = {
  age: 25,
  sex: 'male',
  weightKg: 80,
  heightCm: 180,
  goal: 'bulk',
  sessionsPerWeek: 4,
  activityLevel: 'moderate',
  experience: 'intermediate',
};

/** Duyệt toàn bộ cây object, báo lỗi nếu gặp số không hữu hạn. */
function expectAllFinite(value: unknown, path = 'plan'): void {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `${path} = ${value}`).toBe(true);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => expectAllFinite(v, `${path}[${i}]`));
  } else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([k, v]) => expectAllFinite(v, `${path}.${k}`));
  }
}

describe('sanitization — chống NaN', () => {
  it('toNumber xử lý chuỗi rỗng, undefined, null, rác', () => {
    expect(toNumber('', 70)).toBe(70);
    expect(toNumber('   ', 70)).toBe(70);
    expect(toNumber(undefined, 70)).toBe(70);
    expect(toNumber(null, 70)).toBe(70);
    expect(toNumber('abc', 70)).toBe(70);
    expect(toNumber(NaN, 70)).toBe(70);
    expect(toNumber(Infinity, 70, 0, 300)).toBe(70);
  });

  it('chấp nhận dấu phẩy thập phân kiểu Việt', () => {
    expect(toNumber('72,5', 0)).toBe(72.5);
  });

  it('kẹp giá trị vào khoảng hợp lệ', () => {
    expect(sanitizeProfile({ age: 150 }).age).toBe(100);
    expect(sanitizeProfile({ age: 3 }).age).toBe(18);
    expect(sanitizeProfile({ weightKg: -50 }).weightKg).toBe(30);
  });

  it('toàn bộ input rác vẫn sinh plan không có NaN/Infinity', () => {
    const junk: RawProfileInput = {
      age: '',
      sex: 'x',
      weightKg: 'abc',
      heightCm: undefined,
      goal: null,
      sessionsPerWeek: NaN,
    };
    const plan = generateExpertPlan(junk);
    expectAllFinite(plan);
    expect(generateExpertPlan(null)).toBeTruthy();
    expectAllFinite(generateExpertPlan(undefined));
  });
});

describe('BMR / TDEE / năng lượng (Helms)', () => {
  it('Mifflin-St Jeor: nam 30t 80kg 180cm = 1780', () => {
    expect(calcBMR({ age: 30, weightKg: 80, heightCm: 180, sex: 'male' })).toBe(1780);
  });

  it('nữ thấp hơn nam 166 kcal với cùng chỉ số', () => {
    const m = calcBMR({ age: 30, weightKg: 60, heightCm: 165, sex: 'male' });
    const f = calcBMR({ age: 30, weightKg: 60, heightCm: 165, sex: 'female' });
    expect(m - f).toBe(166);
  });

  it('cut thấp hơn bulk; không bao giờ dưới sàn an toàn', () => {
    const cut = generateExpertPlan({ ...base, goal: 'cut' }).energy;
    const bulk = generateExpertPlan({ ...base, goal: 'bulk' }).energy;
    expect(cut.targetKcal).toBeLessThan(bulk.targetKcal);

    const tiny = generateExpertPlan({
      age: 90, sex: 'female', weightKg: 35, heightCm: 130,
      goal: 'cut', sessionsPerWeek: 2, activityLevel: 'sedentary',
    }).energy;
    expect(tiny.targetKcal).toBeGreaterThanOrEqual(1200);
  });

  it('macro cộng lại xấp xỉ calo mục tiêu', () => {
    const e = generateExpertPlan(base).energy;
    expect(Math.abs(e.macros.kcalCheck - e.targetKcal)).toBeLessThanOrEqual(10);
    expect(e.macros.carbsG).toBeGreaterThanOrEqual(0);
  });
});

describe('Protein theo tuổi (Phillips 2014) — edge cases', () => {
  it('< 30 tuổi: ngưỡng 0.25 g/kg/bữa', () => {
    const p = calcProtein(sanitizeProfile({ ...base, age: 22 }));
    expect(p.ageGroup).toBe('adult');
    expect(p.perMealPerKg).toBe(0.25);
    expect(p.perMealG).toBeGreaterThanOrEqual(Math.round(0.25 * 80));
  });

  it('tuổi nhỏ nhất (18) vẫn dùng ngưỡng chuẩn; dưới 18 bị kẹp lên 18', () => {
    const plan = generateExpertPlan({ ...base, age: 14 });
    expect(plan.inputs.age).toBe(18);
    expect(plan.protein.perMealPerKg).toBe(0.25);
    expectAllFinite(plan);
  });

  it('>= 65 tuổi: phân nhóm older và giữ mức 0.25 g/kg/bữa theo Phillips (2014)', () => {
    const p = calcProtein(sanitizeProfile({ ...base, age: 70 }));
    expect(p.ageGroup).toBe('older');
    expect(p.perMealPerKg).toBe(0.25);
    expect(p.perMealG).toBeGreaterThanOrEqual(Math.round(0.25 * 80));
  });

  it('ranh giới: 64 → adult, 65 → older', () => {
    expect(calcProtein(sanitizeProfile({ ...base, age: 64 })).ageGroup).toBe('adult');
    expect(calcProtein(sanitizeProfile({ ...base, age: 65 })).ageGroup).toBe('older');
    expect(calcProtein(sanitizeProfile({ ...base, age: 64 })).perMealPerKg).toBe(0.25);
    expect(calcProtein(sanitizeProfile({ ...base, age: 65 })).perMealPerKg).toBe(0.25);
  });

  it('tuổi 100 (cận trên) vẫn hợp lệ', () => {
    const plan = generateExpertPlan({ ...base, age: 100 });
    expect(plan.protein.ageGroup).toBe('older');
    expectAllFinite(plan);
  });

  it('số bữa luôn trong [3, 5] và mỗi bữa ≥ ngưỡng', () => {
    for (const age of [18, 29, 30, 64, 65, 80]) {
      for (const goal of ['bulk', 'cut', 'maintain'] as const) {
        const p = calcProtein(sanitizeProfile({ ...base, age, goal }));
        expect(p.mealsPerDay).toBeGreaterThanOrEqual(3);
        expect(p.mealsPerDay).toBeLessThanOrEqual(5);
        expect(p.perMealG).toBeGreaterThanOrEqual(Math.floor(p.perMealPerKg * 80));
      }
    }
  });

  it('đạm mỗi ngày nằm trong khoảng 1.3–1.8 g/kg theo Phillips (2014)', () => {
    const cut = calcProtein(sanitizeProfile({ ...base, goal: 'cut' }));
    const bulk = calcProtein(sanitizeProfile({ ...base, goal: 'bulk' }));
    expect(cut.dailyPerKg).toBeGreaterThanOrEqual(1.3);
    expect(cut.dailyPerKg).toBeLessThanOrEqual(1.8);
    expect(bulk.dailyPerKg).toBe(1.8);
  });
});

describe('Quy tắc an toàn', () => {
  it('BMI < 18.5 + giảm mỡ ⇒ chuyển sang duy trì và có cảnh báo', () => {
    const plan = generateExpertPlan({ ...base, weightKg: 50, heightCm: 180, goal: 'cut' });
    expect(plan.inputs.goal).toBe('cut'); // giữ lựa chọn gốc của người dùng
    expect(plan.energy.adjustmentPct).toBe(0);
    expect(plan.warnings.some((w) => w.includes('BMI'))).toBe(true);
  });

  it('BMI bình thường vẫn được giảm mỡ (-15%)', () => {
    const plan = generateExpertPlan({ ...base, goal: 'cut' });
    expect(plan.energy.adjustmentPct).toBe(-15);
    expect(plan.warnings).toEqual([]);
  });

  it('≥65 tuổi có cảnh báo khám sức khỏe', () => {
    expect(generateExpertPlan({ ...base, age: 66 }).warnings.length).toBeGreaterThan(0);
  });
});

describe('Huấn luyện (Schoenfeld)', () => {
  it('người ≥65 có volume thấp hơn và cường độ chuẩn 65–85% 1RM', () => {
    const young = calcTraining(sanitizeProfile({ ...base, age: 25, experience: 'advanced' }));
    const older = calcTraining(sanitizeProfile({ ...base, age: 68, experience: 'advanced' }));
    expect(older.weeklySetsPerMuscle[1]).toBeLessThan(young.weeklySetsPerMuscle[1]);
    expect(older.rir).toBe('65–85% 1RM');
  });

  it('split khớp số buổi và kẹp 7 → 6', () => {
    expect(calcTraining(sanitizeProfile({ ...base, sessionsPerWeek: 4 })).days).toHaveLength(4);
    const seven = calcTraining(sanitizeProfile({ ...base, sessionsPerWeek: 7 }));
    expect(seven.days).toHaveLength(6);
    expect(seven.notes.some((n) => n.includes('thứ 7'))).toBe(true);
  });

  it('1 buổi/tuần cảnh báo tần suất 1 lần/tuần', () => {
    const t = calcTraining(sanitizeProfile({ ...base, sessionsPerWeek: 1 }));
    expect(t.frequencyPerMuscle).toBe(1);
    expect(t.notes.some((n) => n.includes('1 lần/tuần'))).toBe(true);
  });
});

describe('Smart Confidence Gate', () => {
  it('đủ 5 trường lõi ⇒ ≥ 98 và qua ngưỡng, kể cả khi thiếu trường phụ', () => {
    const core = computeConfidence({
      age: 25, weightKg: 70, heightCm: 175, goal: 'cut', sessionsPerWeek: 3,
    });
    expect(core.score).toBeGreaterThanOrEqual(98);
    expect(core.score).toBeGreaterThan(CONFIDENCE_GATE);
    expect(core.missing).toEqual([]);
  });

  it('thiếu một trường lõi ⇒ dưới ngưỡng và báo trường thiếu', () => {
    const c = computeConfidence({ ...base, weightKg: '' });
    expect(c.score).toBeLessThan(CONFIDENCE_GATE);
    expect(c.missing).toContain('Cân nặng');
  });

  it('giá trị ngoài khoảng không được tính', () => {
    expect(computeConfidence({ ...base, age: 5 }).missing).toContain('Tuổi');
    expect(computeConfidence({ ...base, heightCm: 999 }).missing).toContain('Chiều cao');
  });

  it('form rỗng ⇒ 0 và không NaN', () => {
    const c = computeConfidence({});
    expect(c.score).toBe(0);
    expect(c.missing).toHaveLength(5);
  });
});

// ───────────────────────── Kiểm tra sau review ─────────────────────────
import {
  calcTDEE,
  exerciseKcalPerDay,
  referenceWeightKg,
  muscleFrequency,
  PLAN_VERSION,
} from '../lib/expertCalculator';

describe('Hoạt động hằng ngày không đếm trùng buổi tập', () => {
  it('cùng một người: chọn ít vận động + tập 3 buổi thấp hơn nhiều so với hệ số cũ 1.55', () => {
    const bmr = calcBMR({ age: 28, weightKg: 75, heightCm: 175, sex: 'male' });
    const tdee = calcTDEE(bmr, 'sedentary', 3);
    expect(tdee).toBe(Math.round(bmr * 1.2 + exerciseKcalPerDay(3)));
    expect(tdee).toBeLessThan(Math.round(bmr * 1.55));
  });

  it('nhiều buổi tập ⇒ TDEE cao hơn, và không tăng vô hạn khi số buổi vượt 7', () => {
    const bmr = 1700;
    expect(calcTDEE(bmr, 'light', 5)).toBeGreaterThan(calcTDEE(bmr, 'light', 1));
    expect(exerciseKcalPerDay(50)).toBe(exerciseKcalPerDay(7));
  });
});

describe('Calo hiển thị = calo thực tế', () => {
  it('sàn an toàn được báo rõ: adjustmentPct là mức thực tế, có cờ và cảnh báo', () => {
    const plan = generateExpertPlan({
      age: 40, sex: 'female', weightKg: 43, heightCm: 150,
      goal: 'cut', sessionsPerWeek: 1, activityLevel: 'sedentary',
    });
    const e = plan.energy;
    expect(e.floorApplied).toBe(true);
    expect(e.requestedAdjustmentPct).toBe(-15);
    expect(e.adjustmentPct).toBeGreaterThan(-15);
    expect(Math.abs(e.adjustmentPct - Math.round((e.targetKcal / e.tdee - 1) * 100))).toBe(0);
    expect(plan.warnings.some((w) => w.includes('mức sàn'))).toBe(true);
    expect(Math.abs(e.weeklyChangeKgRange[1])).toBeLessThan(0.45 * 0.6);
  });

  it('không có sàn ⇒ adjustmentPct đúng bằng mức mong muốn', () => {
    const e = generateExpertPlan({ ...base, goal: 'cut' }).energy;
    expect(e.floorApplied).toBe(false);
    expect(e.adjustmentPct).toBe(e.requestedAdjustmentPct);
  });
});

describe('Người nặng cân (BMI > 30)', () => {
  const heavy: RawProfileInput = {
    age: 35, sex: 'male', weightKg: 150, heightCm: 175,
    goal: 'cut', sessionsPerWeek: 3, activityLevel: 'sedentary',
  };

  it('cân nặng tham chiếu liên tục tại BMI 30 và thấp hơn cân thật khi vượt', () => {
    const w30 = 30 * 1.75 * 1.75;
    expect(referenceWeightKg(w30, 175)).toBeCloseTo(w30, 0);
    expect(referenceWeightKg(150, 175)).toBeLessThan(150);
    expect(referenceWeightKg(70, 175)).toBe(70);
  });

  it('macro khả thi: carb không bị ép về ~0, protein không phi thực tế', () => {
    const p = generateExpertPlan(heavy);
    expect(p.protein.dailyG).toBeLessThan(2.2 * 150 * 0.8);
    expect(p.energy.macros.carbsG).toBeGreaterThan(60);
    expect(p.warnings.some((w) => w.includes('BMI trên 30'))).toBe(true);
  });
});

describe('Người từ 65 tuổi giảm mỡ', () => {
  it('thâm hụt tối đa 10%, trẻ hơn vẫn 15%', () => {
    const old = generateExpertPlan({ ...base, age: 68, goal: 'cut' }).energy;
    const young = generateExpertPlan({ ...base, age: 40, goal: 'cut' }).energy;
    expect(old.requestedAdjustmentPct).toBe(-10);
    expect(young.requestedAdjustmentPct).toBe(-15);
  });
});

describe('Tần suất suy ra từ lịch tập', () => {
  it('mọi split 1–6 buổi: mọi nhóm cơ có cùng tần suất và khớp số buổi/split', () => {
    const expected: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 2, 5: 2, 6: 2 };
    for (let n = 1; n <= 6; n++) {
      const t = generateExpertPlan({ ...base, sessionsPerWeek: n }).training;
      const freqs = Object.values(muscleFrequency(t.days));
      expect(new Set(freqs).size, `split ${n} buổi lệch tần suất: ${JSON.stringify(t.frequencyByMuscle)}`).toBe(1);
      expect(t.frequencyPerMuscle).toBe(expected[n]);
    }
  });
});

describe('Parse số nghiêm ngặt', () => {
  it('từ chối hex, số mũ, đơn vị', () => {
    expect(computeConfidence({ ...base, age: '0x1F' }).missing).toContain('Tuổi');
    expect(computeConfidence({ ...base, weightKg: '1e2' }).missing).toContain('Cân nặng');
    expect(computeConfidence({ ...base, weightKg: '70kg' }).missing).toContain('Cân nặng');
    expect(computeConfidence({ ...base, weightKg: '70,5' }).missing).not.toContain('Cân nặng');
  });
});

describe('Quét toàn bộ không gian đầu vào (property sweep)', () => {
  it('mọi tổ hợp đều hữu hạn, macro khớp calo, calo ≥ sàn, 3–5 bữa', () => {
    const goals = ['bulk', 'cut', 'maintain'] as const;
    const sexes = ['male', 'female'] as const;
    const acts = ['sedentary', 'light', 'moderate', 'high', 'athlete'] as const;
    const exps = ['beginner', 'intermediate', 'advanced'] as const;
    let n = 0;
    for (const age of [18, 64, 65, 100])
      for (const weightKg of [30, 45, 80, 150, 300])
        for (const heightCm of [120, 170, 250])
          for (const sex of sexes)
            for (const goal of goals)
              for (const activityLevel of acts)
                for (const experience of [exps[0], exps[2]])
                  for (const sessionsPerWeek of [1, 5, 7]) {
                    const plan = generateExpertPlan({
                      age, sex, weightKg, heightCm, goal, activityLevel, experience, sessionsPerWeek,
                    });
                    const ctx = JSON.stringify({ age, sex, weightKg, heightCm, goal, activityLevel });
                    expectAllFinite(plan);
                    const { energy: e, protein: p } = plan;
                    expect(e.macros.carbsG, ctx).toBeGreaterThanOrEqual(0);
                    expect(Math.abs(e.macros.kcalCheck - e.targetKcal), ctx).toBeLessThanOrEqual(30);
                    expect(e.targetKcal, ctx).toBeGreaterThanOrEqual(Math.max(e.bmr, sex === 'male' ? 1500 : 1200));
                    expect(p.mealsPerDay, ctx).toBeGreaterThanOrEqual(3);
                    expect(p.mealsPerDay, ctx).toBeLessThanOrEqual(5);
                    expect(p.perMealG, ctx).toBeGreaterThanOrEqual(Math.floor(p.perMealPerKg * p.basisWeightKg));
                    expect(plan.version).toBe(PLAN_VERSION);
                    n++;
                  }
    expect(n).toBeGreaterThan(5000);
  }, 60_000);
});

// ───────────────────────── Volume theo cấp độ & guard clauses ─────────────────────────
import { calcBMI, calcEnergy, weeklySetRange } from '../lib/expertCalculator';

describe('Volume động theo cấp độ (Schoenfeld)', () => {
  it('Mới tập 10–12; Trung cấp 12–18; Nâng cao 16–24 set/nhóm cơ/tuần', () => {
    expect(weeklySetRange('beginner', 25)).toEqual([10, 12]);
    expect(weeklySetRange('intermediate', 25)).toEqual([12, 18]);
    expect(weeklySetRange('advanced', 25)).toEqual([16, 24]);
  });

  it('người ≥65 tuổi giảm ~20% nhưng không dưới 6 set; lo ≤ hi', () => {
    for (const exp of ['beginner', 'intermediate', 'advanced'] as const) {
      const [lo, hi] = weeklySetRange(exp, 70);
      expect(lo).toBeGreaterThanOrEqual(6);
      expect(hi).toBeGreaterThanOrEqual(lo);
      expect(hi).toBeLessThan(weeklySetRange(exp, 30)[1] + 1);
    }
    expect(weeklySetRange('intermediate', 70)).toEqual([10, 14]);
  });

  it('khớp vào phác đồ thật và đổi theo cấp độ', () => {
    const t = (experience: RawProfileInput['experience']) => generateExpertPlan({ ...base, experience }).training;
    expect(t('beginner').weeklySetsPerMuscle).toEqual([10, 12]);
    expect(t('intermediate').weeklySetsPerMuscle).toEqual([12, 18]);
    expect(t('advanced').weeklySetsPerMuscle).toEqual([16, 24]);
  });

  it('cấp độ lạ không làm sập (fallback về Mới tập)', () => {
    // @ts-expect-error cố ý truyền giá trị sai kiểu để kiểm tra phòng thủ
    expect(weeklySetRange('guru', 30)).toEqual([10, 12]);
  });

  it('hướng dẫn tăng tải bậc thang (Step Loading) và Unloading theo Schoenfeld', () => {
    const notes = generateExpertPlan({ ...base, experience: 'advanced' }).training.notes.join(' ');
    expect(notes).toContain('Step Loading');
    expect(notes).toContain('Unloading');
  });
});

describe('Guard clauses: không âm, không chia cho 0, không NaN — kể cả khi gọi hàm trực tiếp', () => {
  const garbage = [-5, 0, NaN, Infinity, -Infinity, 1e9];

  it('calcBMR luôn dương và hữu hạn', () => {
    for (const w of garbage) for (const h of garbage) for (const a of garbage) {
      const v = calcBMR({ weightKg: w, heightCm: h, age: a, sex: 'male' });
      expect(Number.isFinite(v) && v > 0, `w=${w} h=${h} a=${a} → ${v}`).toBe(true);
    }
  });

  it('calcBMI: chiều cao 0 / âm không chia cho 0', () => {
    for (const h of garbage) for (const w of garbage) {
      const v = calcBMI(w, h);
      expect(Number.isFinite(v) && v > 0, `w=${w} h=${h} → ${v}`).toBe(true);
    }
  });

  it('referenceWeightKg hữu hạn với đầu vào rác', () => {
    for (const w of garbage) for (const h of garbage) expect(Number.isFinite(referenceWeightKg(w, h))).toBe(true);
  });

  it('calcTDEE/exerciseKcalPerDay chịu được giá trị rác', () => {
    for (const b of garbage) expect(Number.isFinite(calcTDEE(b, 'light', NaN))).toBe(true);
    expect(exerciseKcalPerDay(-3)).toBe(0);
  });

  it('calcProtein/calcEnergy/calcTraining nhận ProfileInput hỏng vẫn ra kết quả hữu hạn', () => {
    const broken = {
      age: -1, sex: 'male', weightKg: 0, heightCm: -10, goal: 'cut',
      sessionsPerWeek: 0, activityLevel: 'light', experience: 'advanced',
    } as unknown as Parameters<typeof calcProtein>[0];
    const protein = calcProtein(broken);
    expectAllFinite(protein);
    expectAllFinite(calcEnergy(broken, protein));
    expectAllFinite(calcTraining(broken));
    expect(calcTraining(broken).days.length).toBeGreaterThanOrEqual(1);
    expect(protein.dailyG).toBeGreaterThan(0);
  });

  it('calcEnergy chịu được ProteinPlan có basisWeightKg hỏng', () => {
    const p = sanitizeProfile(base);
    const protein = { ...calcProtein(p), basisWeightKg: NaN };
    expectAllFinite(calcEnergy(p, protein));
  });
});