import { NextResponse } from 'next/server';
import { authenticateRequest, HttpError, readJsonBody, respondError } from '@/lib/apiHelpers';
import { AdminConfigError, getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { calculateFoodNutrition, getFoodById } from '@/lib/nutritionCatalog';
import { isCalendarDate, mealLogIdSchema, mealLogSchema } from '@/lib/nutritionSchema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SELECT_COLUMNS = 'id, food_id, food_name, portion_g, meal_type, logged_on, kcal, protein_g, carbs_g, fat_g, created_at';

function requestError(error: { code?: string; message?: string }): HttpError {
  if (
    ['PGRST202', 'PGRST205', '42P01', '42703'].includes(error.code ?? '') ||
    /could not find.*(table|column).*schema cache/i.test(error.message ?? '')
  ) {
    return new HttpError(503, 'Cơ sở dữ liệu chưa được cập nhật cho nhật ký dinh dưỡng. Hãy chạy supabase/schema.sql.', 'schema_missing', error.message);
  }
  return new HttpError(500, 'Không thể cập nhật nhật ký dinh dưỡng.', 'nutrition_storage_error', error.message);
}

export async function GET(request: Request) {
  const requestId = crypto.randomUUID().slice(0, 8);
  try {
    const userId = await authenticateRequest('Bạn cần đăng nhập để xem nhật ký dinh dưỡng.');
    const loggedOn = new URL(request.url).searchParams.get('date') ?? '';
    if (!isCalendarDate(loggedOn)) throw new HttpError(400, 'Ngày xem nhật ký không hợp lệ.', 'invalid_date');

    const admin = getSupabaseAdmin();
    const [consentResult, logsResult] = await Promise.all([
      admin.from('nutrition_consents').select('user_id').eq('user_id', userId).maybeSingle(),
      admin.from('meal_logs').select(SELECT_COLUMNS).eq('user_id', userId).eq('logged_on', loggedOn).order('created_at', { ascending: true }),
    ]);
    if (consentResult.error) throw requestError(consentResult.error);
    if (logsResult.error) throw requestError(logsResult.error);
    return NextResponse.json({ consented: Boolean(consentResult.data), entries: logsResult.data ?? [], requestId });
  } catch (error) {
    if (error instanceof AdminConfigError) {
      return respondError(new HttpError(500, 'Máy chủ chưa được cấu hình Supabase.', 'not_configured', error.message), requestId, 'api/nutrition');
    }
    return respondError(error, requestId, 'api/nutrition');
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID().slice(0, 8);
  try {
    const userId = await authenticateRequest('Bạn cần đăng nhập để ghi nhật ký dinh dưỡng.');
    const body = await readJsonBody(request, 4_000);
    const parsed = mealLogSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        'Thông tin món ăn chưa hợp lệ.',
        'validation',
        undefined,
        parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || '(root)',
          message: issue.message,
        })),
      );
    }

    const food = getFoodById(parsed.data.foodId);
    if (!food) throw new HttpError(400, 'Không tìm thấy món ăn trong danh mục đã kiểm chứng.', 'unknown_food');
    const admin = getSupabaseAdmin();

    const { data: existingConsent, error: consentReadError } = await admin
      .from('nutrition_consents')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (consentReadError) throw requestError(consentReadError);
    if (!existingConsent) {
      if (parsed.data.consent !== true) {
        throw new HttpError(403, 'Bạn cần đồng ý lưu nhật ký dinh dưỡng vào tài khoản trước.', 'nutrition_consent_required');
      }
      const { error: consentWriteError } = await admin.from('nutrition_consents').upsert(
        { user_id: userId, consent_version: 'nutrition-log-v1', consent_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      );
      if (consentWriteError) throw requestError(consentWriteError);
    }

    const nutrients = calculateFoodNutrition(food, parsed.data.portionG);
    const { data, error: insertError } = await admin
      .from('meal_logs')
      .insert({
        user_id: userId,
        food_id: food.id,
        food_name: food.name,
        portion_g: parsed.data.portionG,
        meal_type: parsed.data.mealType,
        logged_on: parsed.data.loggedOn,
        kcal: nutrients.kcal,
        protein_g: nutrients.proteinG,
        carbs_g: nutrients.carbsG,
        fat_g: nutrients.fatG,
      })
      .select(SELECT_COLUMNS)
      .single();
    if (insertError) throw requestError(insertError);
    return NextResponse.json({ entry: data, requestId }, { status: 201 });
  } catch (error) {
    if (error instanceof AdminConfigError) {
      return respondError(new HttpError(500, 'Máy chủ chưa được cấu hình Supabase.', 'not_configured', error.message), requestId, 'api/nutrition');
    }
    return respondError(error, requestId, 'api/nutrition');
  }
}

export async function DELETE(request: Request) {
  const requestId = crypto.randomUUID().slice(0, 8);
  try {
    const userId = await authenticateRequest('Bạn cần đăng nhập để xóa nhật ký dinh dưỡng.');
    const url = new URL(request.url);
    const admin = getSupabaseAdmin();

    if (url.searchParams.get('all') === 'true') {
      const { error: logsError } = await admin.from('meal_logs').delete().eq('user_id', userId);
      if (logsError) throw requestError(logsError);
      const { error: consentError } = await admin.from('nutrition_consents').delete().eq('user_id', userId);
      if (consentError) throw requestError(consentError);
      return NextResponse.json({ deleted: 'all', requestId });
    }

    const id = url.searchParams.get('id') ?? '';
    if (!mealLogIdSchema.safeParse(id).success) throw new HttpError(400, 'Mã món ăn không hợp lệ.', 'invalid_id');
    const { data, error: deleteError } = await admin
      .from('meal_logs')
      .delete()
      .eq('user_id', userId)
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (deleteError) throw requestError(deleteError);
    if (!data) throw new HttpError(404, 'Không tìm thấy món trong nhật ký của bạn.', 'not_found');
    return NextResponse.json({ deleted: data.id, requestId });
  } catch (error) {
    if (error instanceof AdminConfigError) {
      return respondError(new HttpError(500, 'Máy chủ chưa được cấu hình Supabase.', 'not_configured', error.message), requestId, 'api/nutrition');
    }
    return respondError(error, requestId, 'api/nutrition');
  }
}
