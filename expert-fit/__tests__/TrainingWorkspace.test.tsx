// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { generateExpertPlan } from '../lib/expertCalculator';

const state = vi.hoisted(() => ({
  plan: null as unknown,
  profileError: null as { code: string; message: string } | null,
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('@/lib/supabaseClient', () => ({
  getSupabaseBrowserClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: () => chain,
        maybeSingle: async () => table === 'expert_plans'
          ? { data: state.plan ? { plan: state.plan } : null, error: null }
          : { data: null, error: state.profileError },
      };
      return chain;
    },
  }),
}));

import TrainingWorkspace from '../components/TrainingWorkspace';

describe('TrainingWorkspace', () => {
  beforeEach(() => {
    state.plan = JSON.parse(JSON.stringify(generateExpertPlan({
      age: 30,
      sex: 'male',
      weightKg: 80,
      heightCm: 180,
      goal: 'maintain',
      sessionsPerWeek: 3,
      activityLevel: 'light',
      experience: 'beginner',
    })));
    state.profileError = { code: '42703', message: 'column user_profiles.training_days does not exist' };
  });
  afterEach(cleanup);

  it('keeps the training page available with a suggested schedule when training_days is missing', async () => {
    render(<TrainingWorkspace />);
    expect(await screen.findByRole('heading', { name: 'Lịch tập của bạn' })).toBeTruthy();
    expect(await screen.findByText(/chạy supabase\/schema.sql để lưu ngày bạn chọn/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Lịch tập tuần này' })).toBeTruthy();
  });
});
