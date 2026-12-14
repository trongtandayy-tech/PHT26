'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FOOD_CATALOG, MEAL_SUGGESTIONS, calculateFoodNutrition, getFoodById } from '@/lib/nutritionCatalog';
import type { MealType } from '@/lib/nutritionSchema';

interface MealEntry {
  id: string;
  food_id: string;
  food_name: string;
  portion_g: number;
  meal_type: MealType;
  logged_on: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  created_at: string;
}

interface ApiResponse {
  error?: string;
  consented?: boolean;
  entries?: MealEntry[];
  entry?: MealEntry;
}

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Bữa sáng',
  lunch: 'Bữa trưa',
  dinner: 'Bữa tối',
  snack: 'Bữa phụ',
};

function localDateValue() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function readResponse(response: Response): Promise<ApiResponse> {
  const payload = (await response.json().catch(() => ({}))) as ApiResponse;
  if (!response.ok) throw new Error(payload.error ?? 'Không thể cập nhật nhật ký dinh dưỡng.');
  return payload;
}

export default function NutritionTracker() {
  const [date, setDate] = useState(localDateValue);
  const [foodId, setFoodId] = useState(FOOD_CATALOG[0].id);
  const [portionG, setPortionG] = useState(String(FOOD_CATALOG[0].defaultPortionG));
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consented, setConsented] = useState(false);
  const [entries, setEntries] = useState<MealEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEntries = useCallback(async (selectedDate: string, signal?: AbortSignal) => {
    const response = await fetch(`/api/nutrition?date=${encodeURIComponent(selectedDate)}`, { signal });
    const payload = await readResponse(response);
    setConsented(Boolean(payload.consented));
    setEntries(payload.entries ?? []);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    loadEntries(date, controller.signal)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Không tải được nhật ký.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, loadEntries]);

  const food = getFoodById(foodId);
  const portion = Number(portionG);
  const estimate = food && Number.isFinite(portion) && portion > 0
    ? calculateFoodNutrition(food, portion)
    : null;
  const totals = useMemo(
    () => entries.reduce(
      (sum, entry) => ({
        kcal: sum.kcal + entry.kcal,
        protein: sum.protein + entry.protein_g,
        carbs: sum.carbs + entry.carbs_g,
        fat: sum.fat + entry.fat_g,
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 },
    ),
    [entries],
  );

  async function addEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!food || !estimate || saving || (!consented && !consentAccepted)) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/nutrition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          foodId,
          portionG: portion,
          mealType,
          loggedOn: date,
          ...(!consented ? { consent: true } : {}),
        }),
      });
      const payload = await readResponse(response);
      if (!payload.entry) throw new Error('Máy chủ không trả về bản ghi vừa lưu.');
      setEntries((current) => [...current, payload.entry!]);
      setConsented(true);
      setConsentAccepted(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được món ăn.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(id: string) {
    setError(null);
    try {
      const response = await fetch(`/api/nutrition?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      await readResponse(response);
      setEntries((current) => current.filter((entry) => entry.id !== id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không xóa được món ăn.');
    }
  }

  async function deleteAll() {
    if (!consented || !window.confirm('Xóa toàn bộ nhật ký dinh dưỡng và rút lại sự đồng ý lưu dữ liệu?')) return;
    setError(null);
    try {
      const response = await fetch('/api/nutrition?all=true', { method: 'DELETE' });
      await readResponse(response);
      setEntries([]);
      setConsented(false);
      setConsentAccepted(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không xóa được nhật ký.');
    }
  }

  function resetEntryForm() {
    const firstFood = FOOD_CATALOG[0];
    setFoodId(firstFood.id);
    setPortionG(String(firstFood.defaultPortionG));
    setMealType('lunch');
    setDate(localDateValue());
    setConsentAccepted(false);
    setError(null);
  }

  return (
    <div className="min-h-screen w-full bg-[#F6F4EF] text-slate-800">
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-8">
        <header className="mb-6">
          <p className="text-sm font-bold tracking-wide text-[#C86D51]">DINH DƯỠNG · NHẬT KÝ CỦA BẠN</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-800">Theo dõi món ăn và năng lượng</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Chọn món trong danh mục, nhập khối lượng ăn được để ước tính calo và các chất đa lượng trong ngày.
            Đây là tham khảo, không thay thế tư vấn dinh dưỡng cá nhân.
          </p>
          <Link
            href="/dashboard"
            className="mt-3 inline-block text-sm font-semibold text-[#2A7B6F] underline underline-offset-2 hover:text-[#23675D]"
          >
            Quay lại trang tổng quan
          </Link>
        </header>

        {error && (
          <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </p>
        )}

        <section
          className="mb-5 rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)]"
          aria-labelledby="daily-totals-title"
        >
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="daily-totals-title" className="text-lg font-bold text-slate-800">Tổng trong ngày</h2>
              <p className="text-xs text-slate-500">Chỉ tính các món đã ghi vào nhật ký.</p>
            </div>
            <label className="text-sm font-medium text-slate-700">
              Ngày
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="ml-2 rounded-xl border border-[#D8D1C3] bg-[#FAF8F4] px-3 py-2 text-slate-800 focus:border-[#2A7B6F] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2A7B6F]/30"
              />
            </label>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Năng lượng', `${totals.kcal.toFixed(1)} kcal`],
              ['Protein', `${totals.protein.toFixed(1)} g`],
              ['Carbohydrate', `${totals.carbs.toFixed(1)} g`],
              ['Chất béo', `${totals.fat.toFixed(1)} g`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[#ECE7DD] bg-[#FAF8F4] p-3">
                <dt className="text-xs font-medium text-slate-500">{label}</dt>
                <dd className="mt-1 text-lg font-bold tabular-nums text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section
            className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)]"
            aria-labelledby="add-meal-title"
          >
            <h2 id="add-meal-title" className="mb-4 text-lg font-bold text-slate-800">Ghi món ăn</h2>
            <form onSubmit={addEntry} className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                Món ăn
                <select
                  value={foodId}
                  onChange={(event) => {
                    const nextFood = getFoodById(event.target.value);
                    setFoodId(event.target.value);
                    if (nextFood) setPortionG(String(nextFood.defaultPortionG));
                  }}
                  className="mt-1.5 w-full rounded-xl border border-[#D8D1C3] bg-[#FAF8F4] px-3 py-2.5 text-slate-800 focus:border-[#2A7B6F] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2A7B6F]/30"
                >
                  <optgroup label="Thực phẩm tham khảo">
                    {FOOD_CATALOG.filter((item) => !item.isRecipe).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Gợi ý món phối mẫu">
                    {MEAL_SUGGESTIONS.map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </optgroup>
                </select>
              </label>

              {food && <p className="text-xs leading-5 text-slate-500">{food.description}</p>}

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-slate-700">
                  Khối lượng (g)
                  <input
                    type="number"
                    min="1"
                    max="2000"
                    step="1"
                    required
                    value={portionG}
                    onChange={(event) => setPortionG(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D1C3] bg-[#FAF8F4] px-3 py-2.5 text-slate-800 focus:border-[#2A7B6F] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2A7B6F]/30"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Bữa ăn
                  <select
                    value={mealType}
                    onChange={(event) => setMealType(event.target.value as MealType)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D1C3] bg-[#FAF8F4] px-3 py-2.5 text-slate-800 focus:border-[#2A7B6F] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2A7B6F]/30"
                  >
                    {Object.entries(MEAL_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
              </div>

              {estimate && (
                <p
                  className="rounded-xl border border-[#F3D3C7] bg-[#FDF3EE] px-3.5 py-2.5 text-sm font-medium text-[#8F432C]"
                  aria-live="polite"
                >
                  Ước tính: {estimate.kcal} kcal · protein {estimate.proteinG} g · carb {estimate.carbsG} g · béo {estimate.fatG} g
                </p>
              )}

              {!consented && (
                <label className="flex items-start gap-2.5 text-xs leading-5 text-slate-600">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(event) => setConsentAccepted(event.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#2A7B6F]"
                  />
                  <span>Đồng ý lưu món ăn, khẩu phần và dinh dưỡng ước tính theo tài khoản để xem lại sau.</span>
                </label>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving || !estimate || (!consented && !consentAccepted)}
                  className="flex-1 rounded-xl bg-[#2A7B6F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#23675D] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {saving ? 'Đang lưu…' : 'Thêm vào nhật ký'}
                </button>
                <button
                  type="button"
                  onClick={resetEntryForm}
                  disabled={saving}
                  className="rounded-xl border border-[#D8D1C3] bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-[#FAF8F4] disabled:opacity-50"
                >
                  Làm mới biểu mẫu
                </button>
              </div>
              <p className="text-xs text-slate-500">Làm mới biểu mẫu không xóa món ăn đã lưu.</p>
            </form>
          </section>

          <section
            className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)]"
            aria-labelledby="meal-log-title"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="meal-log-title" className="text-lg font-bold text-slate-800">Nhật ký trong ngày</h2>
                <p className="text-xs text-slate-500">{entries.length} món · {date}</p>
              </div>
              {consented && (
                <button
                  type="button"
                  onClick={deleteAll}
                  className="text-xs font-medium text-rose-600 underline underline-offset-2 hover:text-rose-800"
                >
                  Xóa toàn bộ
                </button>
              )}
            </div>
            {loading ? (
              <p role="status" className="py-8 text-center text-sm text-slate-500">Đang tải nhật ký…</p>
            ) : entries.length ? (
              <ul className="divide-y divide-[#ECE7DD]">
                {entries.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{entry.food_name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {MEAL_LABELS[entry.meal_type]} · {entry.portion_g} g · {entry.kcal} kcal
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        P {entry.protein_g} g · C {entry.carbs_g} g · F {entry.fat_g} g
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteEntry(entry.id)}
                      aria-label={`Xóa ${entry.food_name}`}
                      className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
                    >
                      Xóa
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-slate-500">
                {error ? 'Không thể tải dữ liệu.' : 'Chưa có món nào được ghi cho ngày này.'}
              </p>
            )}
          </section>
        </div>

        <footer className="mt-6 space-y-2 rounded-2xl border border-[#E6E1D6] bg-white p-5 text-xs leading-5 text-slate-500">
          <p>
            Dữ liệu thực phẩm tham khảo từ USDA FoodData Central, cơ sở SR Legacy (bản April 2018), tính trên 100 g phần ăn được.
            Giá trị món thật có thể khác theo giống, cách nấu, nhãn hàng và lượng dầu/sốt; số liệu không phải phân tích thành phần món Việt.
          </p>
          <p>
            Nguồn:{' '}
            <a
              href="https://fdc.nal.usda.gov/"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[#2A7B6F] underline"
            >
              USDA FoodData Central
            </a>
            . Mã FDC của nguyên liệu được ghi trong danh mục ứng dụng.
          </p>
        </footer>
      </main>
    </div>
  );
}