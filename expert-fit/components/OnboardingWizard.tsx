'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CONFIDENCE_GATE,
  computeConfidence,
  generateExpertPlan,
  type ExpertPlan,
  type RawProfileInput,
} from '@/lib/expertCalculator';
import { WEEKDAYS, type WeekdayId } from '@/lib/trainingCalendar';


type FormState = Record<keyof RawProfileInput, string>;

/** Smart defaults chỉ áp cho trường phụ; trường lõi để trống để người dùng chủ động nhập. */
const INITIAL: FormState = {
  age: '',
  sex: 'male',
  weightKg: '',
  heightCm: '',
  goal: '',
  sessionsPerWeek: '',
  activityLevel: 'light',
  experience: 'beginner',
};

const STEPS = ['Cơ thể', 'Mục tiêu', 'Lối sống'] as const;

const field =
  'w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-zinc-100 placeholder-zinc-500 ' +
  'focus:border-yellow-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/40';

function Field({
  label,
  hint,
  group,
  children,
}: {
  label: string;
  hint?: string;
  group?: boolean; // true khi chứa nhóm nút: dùng <div> để click nhãn không kích hoạt nhầm nút đầu tiên
  children: React.ReactNode;
}) {
  const Wrapper = group ? 'div' : 'label';
  return (
    <Wrapper className="block">
      <span className="mb-1.5 block text-sm font-medium text-zinc-200">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </Wrapper>
  );
}

function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: { id: T; label: string; desc?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
      {options.map((o) => {
        const active = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={`rounded-lg border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60 ${
              active
                ? 'border-yellow-400 bg-yellow-400/10 text-yellow-100'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
            }`}
          >
            <span className="block text-sm font-medium">{o.label}</span>
            {o.desc && <span className="block text-xs text-zinc-500">{o.desc}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface ApiPayload {
  error?: string;
  detail?: string;
  requestId?: string;
  issues?: { field: string; message: string }[];
  plan?: ExpertPlan;
}

function describeApiError(status: number, p: ApiPayload): string {
  if (status === 401) return 'Bạn cần đăng nhập để lưu phác đồ.';
  if (p.issues?.length) return p.issues.map((i) => i.message).join('. ') + '.';
  const base = p.error ?? 'Không lưu được phác đồ, vui lòng thử lại.';
  const extra = [p.detail && `chi tiết: ${p.detail}`, p.requestId && `mã: ${p.requestId}`].filter(Boolean).join('; ');
  return extra ? `${base} (${extra})` : base;
}

export default function OnboardingWizard({ onComplete }: { onComplete?: (plan: ExpertPlan) => void }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(INITIAL);
  const [trainingDays, setTrainingDays] = useState<WeekdayId[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const inFlight = useRef(false); // khóa ĐỒNG BỘ chống double-submit (state cập nhật bất đồng bộ nên chưa đủ)
  const [error, setError] = useState<string | null>(null);
  const [screening, setScreening] = useState(false); // xác nhận sàng lọc sức khỏe
  const [consent, setConsent] = useState(false); // đồng ý xử lý dữ liệu sức khỏe

  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const input = (k: keyof FormState) => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k)(e.target.value),
  });

  const confidence = useMemo(() => computeConfidence(form), [form]);
  const confidenceOk = confidence.score > CONFIDENCE_GATE;
  const trainingDaysRequired = Math.min(Number(form.sessionsPerWeek) || 0, 6);
  const trainingDaysOk = trainingDays.length === 0 || trainingDays.length === trainingDaysRequired;
  const unlocked = confidenceOk && screening && consent && trainingDaysOk;

  async function handleSubmit() {
    // Khóa bằng ref: chặn mọi lần bấm thứ hai trước khi React kịp render lại nút ở trạng thái disabled
    if (inFlight.current || !unlocked) return;
    inFlight.current = true;
    setIsLoading(true);
    setError(null);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000); // không để nút bị khóa vô hạn
    let navigating = false;
    try {
      // Phác đồ được tính và lưu Ở SERVER; client chỉ gửi hồ sơ và hai xác nhận.
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: { ...form, trainingDays }, consent, screening }),
        signal: controller.signal,
      });
      const payload = (await res.json().catch(() => ({}))) as ApiPayload;
      if (!res.ok || !payload.plan) throw new Error(describeApiError(res.status, payload));

      if (onComplete) {
        onComplete(payload.plan);
      } else {
        navigating = true; // giữ khóa trong lúc chuyển trang để không gửi lần nữa
        const returnToTraining = new URLSearchParams(window.location.search).get('returnTo') === 'training';
        router.push(returnToTraining ? '/training' : '/dashboard');
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        setError('Máy chủ phản hồi quá chậm. Hãy kiểm tra kết nối rồi thử lại.');
      } else {
        setError(e instanceof Error ? e.message : 'Đã có lỗi không xác định, vui lòng thử lại.');
      }
    } finally {
      clearTimeout(timer);
      if (!navigating) {
        inFlight.current = false;
        setIsLoading(false);
      }
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">Tạo phác đồ cá nhân</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Điền 5 thông tin cốt lõi, phần còn lại đã có giá trị gợi ý.
      </p>

      {/* Confidence Meter */}
      <div className="mt-6" aria-live="polite">
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="text-zinc-300">Độ đầy đủ thông tin</span>
          <span className={`font-semibold tabular-nums ${confidenceOk ? 'text-teal-300' : 'text-yellow-300'}`}>
            {confidence.score}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={confidence.score}
          aria-label="Độ đầy đủ thông tin"
          className="relative h-2.5 overflow-hidden rounded-full bg-zinc-800"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${confidenceOk ? 'bg-teal-400' : 'bg-yellow-400'}`}
            style={{ width: `${confidence.score}%` }}
          />
          <div
            className="absolute inset-y-0 w-px bg-zinc-100/70"
            style={{ left: `${CONFIDENCE_GATE}%` }}
            title={`Mốc mở khóa ${CONFIDENCE_GATE}%`}
          />
        </div>
        <p className="mt-1.5 min-h-[1.25rem] text-xs text-zinc-500">
          {confidenceOk
            ? 'Đã đủ dữ liệu để khởi tạo phác đồ.'
            : `Còn thiếu: ${confidence.missing.join(', ')}.`}
        </p>
      </div>

      {/* Stepper */}
      <ol className="mt-6 flex gap-2" aria-label="Các bước">
        {STEPS.map((name, idx) => (
          <li key={name} className="flex-1">
            <button
              type="button"
              onClick={() => setStep(idx)}
              disabled={isLoading}
              aria-current={idx === step ? 'step' : undefined}
              className={`w-full rounded-lg border px-2 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60 ${
                idx === step
                  ? 'border-yellow-400 text-yellow-200'
                  : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {idx + 1}. {name}
            </button>
          </li>
        ))}
      </ol>

      <fieldset disabled={isLoading} className="mt-6 min-w-0 space-y-5 border-0 p-0">
        {step === 0 && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Tuổi" hint="Từ 18 tuổi trở lên">
                <input {...input('age')} type="text" inputMode="numeric" placeholder="25" className={field} />
              </Field>
              <Field group label="Giới tính">
                <Choice
                  label="Giới tính"
                  value={form.sex}
                  onChange={set('sex')}
                  options={[
                    { id: 'male', label: 'Nam' },
                    { id: 'female', label: 'Nữ' },
                  ]}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Cân nặng (kg)" hint="Dùng dấu phẩy hoặc chấm đều được">
                <input {...input('weightKg')} type="text" inputMode="decimal" placeholder="70" className={field} />
              </Field>
              <Field label="Chiều cao (cm)">
                <input {...input('heightCm')} type="text" inputMode="decimal" placeholder="170" className={field} />
              </Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <Field group label="Mục tiêu chính">
              <Choice
                label="Mục tiêu"
                value={form.goal}
                onChange={set('goal')}
                options={[
                  { id: 'bulk', label: 'Tăng cơ', desc: 'Dư calo nhẹ' },
                  { id: 'cut', label: 'Giảm mỡ', desc: 'Thâm hụt vừa phải' },
                  { id: 'maintain', label: 'Duy trì', desc: 'Giữ cân nặng' },
                ]}
              />
            </Field>
            <Field group label="Số buổi tập mỗi tuần">
              <Choice
                label="Số buổi tập mỗi tuần"
                value={form.sessionsPerWeek}
                onChange={set('sessionsPerWeek')}
                options={['1', '2', '3', '4', '5', '6'].map((n) => ({ id: n, label: `${n} buổi` }))}
              />
            </Field>
            <Field
              group
              label="Ngày bạn có thể tập"
              hint="Không bắt buộc. Bỏ chọn tất cả để ứng dụng tự xếp lịch linh hoạt."
            >
              <div role="group" aria-label="Ngày có thể tập" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {WEEKDAYS.map((day) => {
                  const active = trainingDays.includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setTrainingDays((current) =>
                          active ? current.filter((value) => value !== day.id) : [...current, day.id],
                        )
                      }
                      className={`rounded-lg border px-2 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60 ${
                        active
                          ? 'border-yellow-400 bg-yellow-400/10 text-yellow-100'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-500'
                      }`}
                    >
                      {day.shortLabel}
                    </button>
                  );
                })}
              </div>
              {trainingDays.length > 0 && (
                <p className={`mt-2 text-xs ${trainingDaysOk ? 'text-zinc-500' : 'text-yellow-300'}`} aria-live="polite">
                  {trainingDaysOk
                    ? `Đã chọn ${trainingDays.length} ngày; lịch sẽ theo các ngày này.`
                    : `Bạn chọn ${trainingDays.length}/${trainingDaysRequired} ngày tập. Chọn đủ số ngày hoặc bỏ chọn để dùng lịch linh hoạt.`}
                </p>
              )}
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <Field group label="Công việc và sinh hoạt hằng ngày" hint="Không tính các buổi tập ở bước 2 (đã được tính riêng)">
              <Choice
                label="Hoạt động hằng ngày"
                value={form.activityLevel}
                onChange={set('activityLevel')}
                options={[
                  { id: 'sedentary', label: 'Ngồi nhiều', desc: 'Văn phòng, học online' },
                  { id: 'light', label: 'Đi lại nhẹ', desc: 'Sinh viên, đứng một phần ngày' },
                  { id: 'moderate', label: 'Đi lại nhiều', desc: 'Giáo viên, bán hàng' },
                  { id: 'high', label: 'Lao động tay chân', desc: 'Xây dựng, phục vụ' },
                  { id: 'athlete', label: 'Rất nặng', desc: 'Khuân vác cả ngày' },
                ]}
              />
            </Field>
            <Field group label="Kinh nghiệm tập kháng lực">
              <Choice
                label="Kinh nghiệm"
                value={form.experience}
                onChange={set('experience')}
                options={[
                  { id: 'beginner', label: 'Mới bắt đầu', desc: 'Mới tập hoặc quay lại sau nghỉ' },
                  { id: 'intermediate', label: 'Đã có nền tảng', desc: 'Tập đều, nắm bài cơ bản' },
                  { id: 'advanced', label: 'Nâng cao', desc: 'Kỹ thuật và hồi phục ổn định' },
                ]}
              />
            </Field>
            <fieldset className="space-y-3 rounded-lg border border-zinc-800 p-4">
              <legend className="px-1 text-sm font-medium text-zinc-200">Trước khi tạo phác đồ</legend>
              <label className="flex items-start gap-3 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  checked={screening}
                  onChange={(e) => setScreening(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-yellow-400"
                />
                <span>
                  Tôi từ 18 tuổi trở lên, không mang thai hoặc cho con bú, không có bệnh thận hay tiền sử rối loạn ăn uống,
                  hoặc đã được bác sĩ đồng ý cho áp dụng chế độ ăn và tập luyện.
                </span>
              </label>
              <label className="flex items-start gap-3 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-yellow-400"
                />
                <span>
                  Tôi đồng ý cho ứng dụng lưu cân nặng, chiều cao và mục tiêu của tôi để tạo phác đồ.{' '}
                  <Link href="/privacy" className="text-yellow-300 underline underline-offset-2">
                    Chính sách quyền riêng tư
                  </Link>
                  . Bạn có thể xóa dữ liệu bất cứ lúc nào trong trang phác đồ.
                </span>
              </label>
            </fieldset>
          </>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="mt-5 rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="mt-8 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || isLoading}
          className="rounded-lg px-4 py-2.5 text-sm text-zinc-400 transition hover:text-zinc-100 disabled:invisible"
        >
          Quay lại
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            disabled={isLoading}
            className="rounded-lg border border-zinc-600 px-5 py-2.5 text-sm font-medium text-zinc-100 transition hover:border-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
          >
            Tiếp theo
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!unlocked || isLoading}
            aria-busy={isLoading}
            className="rounded-lg bg-yellow-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-yellow-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-200 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            {isLoading ? 'Đang khởi tạo…' : 'Khởi tạo phác đồ'}
          </button>
        )}
      </div>

      {step === STEPS.length - 1 && !unlocked && (
        <p className="mt-3 text-right text-xs text-zinc-500">
          Nút khởi tạo mở khi đủ thông tin, chọn ngày tập hợp lệ (nếu có) và bạn đã tick cả hai xác nhận.
        </p>
      )}
    </section>
  );
}
