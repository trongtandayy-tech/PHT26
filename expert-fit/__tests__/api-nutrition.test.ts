import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  user: { id: 'user-123' } as { id: string } | null,
  consented: false,
  logs: [] as Record<string, unknown>[],
  queryError: null as { code: string; message: string } | null,
}));

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
  }),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      let action = 'select';
      let inserted: Record<string, unknown> | null = null;
      const matches = (row: Record<string, unknown>) =>
        Object.entries(filters).every(([key, value]) => row[key] === value);
      const query: Record<string, (...args: any[]) => any> = {
        select: () => query,
        eq: (key: string, value: unknown) => {
          filters[key] = value;
          return query;
        },
        order: () => query,
        maybeSingle: async () => {
          if (state.queryError) return { data: null, error: state.queryError };
          if (table === 'nutrition_consents') return { data: state.consented ? { user_id: 'user-123' } : null, error: null };
          const row = state.logs.find(matches);
          if (action === 'delete' && row) state.logs = state.logs.filter((candidate) => candidate !== row);
          return { data: row ?? null, error: null };
        },
        upsert: async () => {
          state.consented = true;
          return { error: null };
        },
        insert: (row: Record<string, unknown>) => {
          inserted = { id: 'meal-1', ...row, created_at: '2025-03-01T12:00:00Z' };
          state.logs.push(inserted);
          return query;
        },
        single: async () => ({ data: inserted, error: null }),
        delete: () => {
          action = 'delete';
          return query;
        },
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => {
          if (state.queryError) return Promise.resolve({ data: null, error: state.queryError }).then(resolve, reject);
          if (action === 'delete') {
            if (table === 'meal_logs') state.logs = state.logs.filter((row) => !matches(row));
            if (table === 'nutrition_consents' && filters.user_id === 'user-123') state.consented = false;
          }
          const rows = table === 'meal_logs' ? state.logs.filter(matches) : [];
          return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  }),
}));

import { DELETE, GET, POST } from '../app/api/nutrition/route';

const call = (method: string, url: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
const json = async (response: Response) => (await response.json()) as Record<string, any>;

describe('/api/nutrition', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
    state.user = { id: 'user-123' };
    state.consented = false;
    state.logs = [];
    state.queryError = null;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('rejects unauthenticated requests and invalid dates', async () => {
    state.user = null;
    expect((await GET(call('GET', '/api/nutrition?date=2025-03-01'))).status).toBe(401);
    state.user = { id: 'user-123' };
    const invalid = await GET(call('GET', '/api/nutrition?date=2025-02-29'));
    expect(invalid.status).toBe(400);
    expect((await json(invalid)).code).toBe('invalid_date');
  });

  it('explains that the Supabase schema needs updating when nutrition tables are missing', async () => {
    state.queryError = {
      code: 'PGRST205',
      message: "Could not find the table 'public.nutrition_consents' in the schema cache",
    };
    const response = await GET(call('GET', '/api/nutrition?date=2025-03-01'));
    expect(response.status).toBe(503);
    expect((await json(response)).code).toBe('schema_missing');
  });

  it('requires consent, calculates nutrients on the server, and uses the authenticated account id', async () => {
    const body = { foodId: 'rice-white-cooked', portionG: 150, mealType: 'lunch', loggedOn: '2025-03-01' };
    const denied = await POST(call('POST', '/api/nutrition', body));
    expect(denied.status).toBe(403);
    expect(state.logs).toHaveLength(0);

    const saved = await POST(call('POST', '/api/nutrition', { ...body, consent: true }));
    const payload = await json(saved);
    expect(saved.status).toBe(201);
    expect(payload.entry).toMatchObject({
      user_id: 'user-123',
      food_id: 'rice-white-cooked',
      kcal: 195,
      protein_g: 4,
      carbs_g: 42.3,
      fat_g: 0.4,
    });
    expect(state.consented).toBe(true);
  });

  it('removes all logs and stored consent only for the authenticated account', async () => {
    state.consented = true;
    state.logs = [
      { id: 'meal-1', user_id: 'user-123', logged_on: '2025-03-01' },
      { id: 'other-user-meal', user_id: 'user-456', logged_on: '2025-03-01' },
    ];
    const response = await DELETE(call('DELETE', '/api/nutrition?all=true'));
    expect(response.status).toBe(200);
    expect(state.consented).toBe(false);
    expect(state.logs.map((row) => row.id)).toEqual(['other-user-meal']);
  });
});
