// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import NutritionTracker from '../components/NutritionTracker';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('NutritionTracker', () => {
  it('requires explicit consent before the first account-backed food log', async () => {
    const entry = {
      id: 'meal-1',
      food_id: 'rice-white-cooked',
      food_name: 'Cơm trắng nấu chín',
      portion_g: 150,
      meal_type: 'lunch',
      logged_on: '2025-03-01',
      kcal: 195,
      protein_g: 4,
      carbs_g: 42.3,
      fat_g: 0.4,
      created_at: '2025-03-01T12:00:00Z',
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ consented: false, entries: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ entry }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<NutritionTracker />);

    await screen.findByText('Chưa có món nào được ghi cho ngày này.');
    const addButton = screen.getByRole('button', { name: 'Thêm vào nhật ký' }) as HTMLButtonElement;
    expect(addButton.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(addButton.disabled).toBe(false);
    fireEvent.click(addButton);

    await screen.findByText('Cơm trắng nấu chín');
    const [, request] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.parse(request.body as string)).toMatchObject({
      foodId: 'rice-white-cooked',
      portionG: 150,
      consent: true,
    });

    fireEvent.change(screen.getByLabelText('Món ăn'), { target: { value: 'chicken-breast-roasted' } });
    fireEvent.change(screen.getByLabelText('Khối lượng (g)'), { target: { value: '250' } });
    fireEvent.change(screen.getByLabelText('Bữa ăn'), { target: { value: 'breakfast' } });
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới biểu mẫu' }));
    expect((screen.getByLabelText('Món ăn') as HTMLSelectElement).value).toBe('rice-white-cooked');
    expect((screen.getByLabelText('Khối lượng (g)') as HTMLInputElement).value).toBe('150');
    expect((screen.getByLabelText('Bữa ăn') as HTMLSelectElement).value).toBe('lunch');
    expect(screen.getAllByRole('listitem').length).toBe(1);
  });

  it('allows consent withdrawal and removal of all account logs even when the selected day is empty', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ consented: true, entries: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ deleted: 'all' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<NutritionTracker />);

    const deleteAll = await screen.findByRole('button', { name: 'Xóa toàn bộ' });
    fireEvent.click(deleteAll);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1][0]).toBe('/api/nutrition?all=true');
    await screen.findByRole('checkbox');
  });
});
