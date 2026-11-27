/**
 * exportUtils.ts — chỉ chạy ở client.
 *
 * PDF: jsPDF không có sẵn font hỗ trợ tiếng Việt. Ta nhúng Roboto (TTF) từ /public/fonts/.
 *      Nếu tải font thất bại → tự động bỏ dấu và dùng Helvetica để PDF KHÔNG bị lỗi ký tự.
 * CSV: UTF-8 có BOM (Excel đọc đúng tiếng Việt), CRLF, escape dấu ", chống CSV injection.
 * Cả hai hàm dùng khóa chung (runExclusive) để không chạy chồng chéo.
 */
import type { ExpertPlan } from '@/lib/expertCalculator';

export type PlanRow = [section: string, label: string, value: string];

const GOAL_LABEL = { bulk: 'Tăng cơ', cut: 'Giảm mỡ', maintain: 'Duy trì' } as const;
const SEX_LABEL = { male: 'Nam', female: 'Nữ' } as const;
const ACTIVITY_LABEL = {
  sedentary: 'Ngồi nhiều (văn phòng)',
  light: 'Đứng/đi lại nhẹ',
  moderate: 'Đi lại nhiều',
  high: 'Lao động tay chân',
  athlete: 'Lao động rất nặng',
} as const;
const EXP_LABEL = { beginner: 'Mới tập', intermediate: 'Trung cấp', advanced: 'Nâng cao' } as const;

const adjustText = (n: number) => {
  const r = Math.round(n);
  return r > 0 ? `dư ${r}%` : r < 0 ? `thâm hụt ${Math.abs(r)}%` : 'duy trì (0%)';
};

/** Ngày theo GIỜ ĐỊA PHƯƠNG của người dùng (không phải UTC), dạng YYYY-MM-DD. */
export function localDateStamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const goalText = (plan: ExpertPlan) =>
  plan.effectiveGoal === plan.inputs.goal
    ? GOAL_LABEL[plan.inputs.goal]
    : `${GOAL_LABEL[plan.effectiveGoal]} (bạn chọn ${GOAL_LABEL[plan.inputs.goal]}, đã điều chỉnh vì lý do an toàn)`;

/** Một nguồn dữ liệu chung cho cả PDF và CSV. */
export function planToRows(plan: ExpertPlan): PlanRow[] {
  const { inputs: i, energy: e, protein: p, training: t } = plan;
  const rows: PlanRow[] = [
    ['Hồ sơ', 'Tuổi', `${i.age}`],
    ['Hồ sơ', 'Giới tính', SEX_LABEL[i.sex]],
    ['Hồ sơ', 'Cân nặng', `${i.weightKg} kg`],
    ['Hồ sơ', 'Chiều cao', `${i.heightCm} cm`],
    ['Hồ sơ', 'Mục tiêu áp dụng', goalText(plan)],
    ['Hồ sơ', 'Số buổi tập/tuần', `${i.sessionsPerWeek}`],
    ['Hồ sơ', 'Mức vận động', ACTIVITY_LABEL[i.activityLevel]],
    ['Hồ sơ', 'Kinh nghiệm', EXP_LABEL[i.experience]],
    ['Hồ sơ', 'Độ đầy đủ thông tin', `${plan.confidence.score}%`],
    ...plan.warnings.map((w): PlanRow => ['Cảnh báo an toàn', 'Lưu ý', w]),

    ['Helms — Năng lượng', 'BMR (Mifflin-St Jeor)', `${e.bmr} kcal`],
    ['Helms — Năng lượng', 'Hệ số hoạt động hằng ngày', `${e.activityFactor} (chưa gồm tập luyện)`],
    ['Helms — Năng lượng', 'Calo tập luyện trung bình', `${e.exerciseKcal} kcal/ngày`],
    ['Helms — Năng lượng', 'TDEE', `${e.tdee} kcal`],
    ['Helms — Năng lượng', 'Điều chỉnh calo', adjustText(e.adjustmentPct)],
    ['Helms — Năng lượng', 'Calo mục tiêu', `${e.targetKcal} kcal/ngày`],
    ['Helms — Năng lượng', 'Protein', `${e.macros.proteinG} g`],
    ['Helms — Năng lượng', 'Chất béo', `${e.macros.fatG} g`],
    ['Helms — Năng lượng', 'Carbohydrate', `${e.macros.carbsG} g`],
    ['Helms — Năng lượng', 'Tốc độ cân nặng mục tiêu', `${e.weeklyChangeKgRange[0]} đến ${e.weeklyChangeKgRange[1]} kg/tuần`],
    ...e.autoregulation.map((s): PlanRow => ['Helms — Năng lượng', 'Tự điều chỉnh', s]),

    ['Phillips — Protein', 'Nhóm tuổi', p.ageGroup === 'older' ? '≥ 65 tuổi' : '< 65 tuổi'],
    ['Phillips — Protein', 'Protein mỗi ngày', `${p.dailyG} g (${p.dailyPerKg} g/kg trên ${p.basisWeightKg} kg)`],
    ['Phillips — Protein', 'Ngưỡng mỗi bữa', `${p.perMealPerKg} g/kg`],
    ['Phillips — Protein', 'Số bữa', `${p.mealsPerDay}`],
    ['Phillips — Protein', 'Protein mỗi bữa', `${p.perMealG} g`],
    ['Phillips — Protein', 'Ngưỡng leucine/bữa', `${p.leucineThresholdG} g`],
    ...p.notes.map((s): PlanRow => ['Phillips — Protein', 'Ghi chú', s]),

    ['Schoenfeld — Tập luyện', 'Split', t.splitName],
    ['Schoenfeld — Tập luyện', 'Tần suất mỗi nhóm cơ', `${t.frequencyPerMuscle} lần/tuần`],
    ['Schoenfeld — Tập luyện', 'Volume', `${t.weeklySetsPerMuscle[0]}–${t.weeklySetsPerMuscle[1]} set/nhóm cơ/tuần`],
    ['Schoenfeld — Tập luyện', 'Set mỗi nhóm cơ mỗi buổi', `${t.setsPerMusclePerSession}`],
    ['Schoenfeld — Tập luyện', 'Rep (compound / isolation)', `${t.repRanges.compound} / ${t.repRanges.isolation}`],
    ['Schoenfeld — Tập luyện', 'RIR', t.rir],
    ['Schoenfeld — Tập luyện', 'Nghỉ giữa set', t.restSeconds],
    ...t.days.map((d, idx): PlanRow => ['Schoenfeld — Tập luyện', `Buổi ${idx + 1}: ${d.name}`, d.focus.join(', ')]),
    ...t.notes.map((s): PlanRow => ['Schoenfeld — Tập luyện', 'Ghi chú', s]),
  ];
  return rows;
}

// ───────────────────────── Khóa chống chạy chồng ─────────────────────────
let exporting = false;
async function runExclusive<T>(fn: () => Promise<T>): Promise<T> {
  if (exporting) throw new Error('Đang xuất một tệp khác, vui lòng đợi.');
  exporting = true;
  try {
    return await fn();
  } finally {
    exporting = false;
  }
}

// ───────────────────────── Helpers ─────────────────────────
function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stamp(plan: ExpertPlan): string {
  const d = new Date(plan.generatedAt);
  return localDateStamp(Number.isNaN(d.getTime()) ? new Date() : d);
}

export function stripDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[≥]/g, '>=')
    .replace(/[–—]/g, '-');
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không tải được font: ${url}`);
  return arrayBufferToBase64(await res.arrayBuffer());
}

// ───────────────────────── CSV ─────────────────────────
// Số có dấu (vd "-0.8 đến -0.4 kg/tuần") là hợp lệ, miễn không chứa ký tự dùng để dựng công thức.
const SAFE_SIGNED_NUMBER = /^[+-]?\d+([.,]\d+)?(\s|%|$)/;
const FORMULA_CHARS = /[=@|;]/;

function csvCell(value: string): string {
  let v = value ?? '';
  // Chống CSV/Formula injection khi mở bằng Excel/Sheets
  const startsRisky = /^[=+\-@\t\r]/.test(v);
  if (startsRisky && !(SAFE_SIGNED_NUMBER.test(v) && !FORMULA_CHARS.test(v))) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

export function buildCSV(plan: ExpertPlan): string {
  const header = ['Mục', 'Chỉ số', 'Giá trị'].map(csvCell).join(',');
  const body = planToRows(plan).map((r) => r.map(csvCell).join(','));
  // Dòng `sep=,` buộc Excel dùng dấu phẩy bất kể cài đặt vùng (Excel tiếng Việt mặc định dùng dấu chấm phẩy).
  return '\uFEFF' + ['sep=,', header, ...body].join('\r\n');
}

export async function exportPlanToCSV(plan: ExpertPlan): Promise<void> {
  return runExclusive(async () => {
    const blob = new Blob([buildCSV(plan)], { type: 'text/csv;charset=utf-8;' });
    saveBlob(blob, `expert-fit-${stamp(plan)}.csv`);
  });
}

// ───────────────────────── PDF ─────────────────────────
const FONT_REGULAR_URL = '/fonts/Roboto-Regular.ttf';
const FONT_BOLD_URL = '/fonts/Roboto-Bold.ttf';

export async function exportPlanToPDF(plan: ExpertPlan): Promise<void> {
  return runExclusive(async () => {
    // Dynamic import: tránh lỗi SSR và giảm bundle ban đầu
    const [{ jsPDF }, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const autoTable = autoTableMod.default;

    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    let fontName = 'helvetica';
    let unicodeOk = false;
    try {
      const [regular, bold] = await Promise.all([fetchFontBase64(FONT_REGULAR_URL), fetchFontBase64(FONT_BOLD_URL)]);
      doc.addFileToVFS('Roboto-Regular.ttf', regular);
      doc.addFileToVFS('Roboto-Bold.ttf', bold);
      doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
      doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');
      fontName = 'Roboto';
      unicodeOk = true;
    } catch {
      // Fallback: bỏ dấu để tránh ký tự lỗi
    }
    const t = (s: string) => (unicodeOk ? s : stripDiacritics(s));

    const pageW = doc.internal.pageSize.getWidth();
    const margin = 40;

    doc.setFont(fontName, 'bold');
    doc.setFontSize(20);
    doc.text(t('Phác đồ Expert Fit'), margin, 56);
    doc.setFont(fontName, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(t(`Ngày tạo: ${stamp(plan)}  |  Độ đầy đủ thông tin: ${plan.confidence.score}%`), margin, 74);
    doc.setTextColor(0);

    // Gom hàng theo mục
    const rows = planToRows(plan);
    const sections = Array.from(new Set(rows.map((r) => r[0])));
    let y = 96;

    for (const section of sections) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [[t(section), '']],
        body: rows.filter((r) => r[0] === section).map((r) => [t(r[1]), t(r[2])]),
        theme: 'grid',
        styles: { font: fontName, fontSize: 9, cellPadding: 5, overflow: 'linebreak' },
        headStyles: { font: fontName, fontStyle: 'bold', fillColor: [30, 41, 59], textColor: 255 },
        columnStyles: { 0: { cellWidth: 150, fontStyle: 'bold' }, 1: { cellWidth: pageW - margin * 2 - 150 } },
        didParseCell: (data) => {
          // Gộp ô tiêu đề mục cho gọn
          if (data.section === 'head' && data.column.index === 0) data.cell.colSpan = 2;
        },
      });
      const last = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
      y = (last?.finalY ?? y) + 16;
    }

    const pages = doc.getNumberOfPages();
    for (let n = 1; n <= pages; n++) {
      doc.setPage(n);
      doc.setFont(fontName, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(t(`Trang ${n}/${pages} — Chỉ mang tính tham khảo, không thay thế tư vấn y tế.`), margin, doc.internal.pageSize.getHeight() - 20);
    }

    doc.save(`expert-fit-${stamp(plan)}.pdf`);
  });
}
