import { describe, expect, it } from 'vitest';
import { calculateFoodNutrition, FOOD_CATALOG, getFoodById, MEAL_SUGGESTIONS } from '../lib/nutritionCatalog';

describe('nutrition catalog', () => {
  it('scales verified USDA per-100 g nutrients to the entered portion', () => {
    const rice = getFoodById('rice-white-cooked');
    expect(rice).toBeTruthy();
    expect(calculateFoodNutrition(rice!, 150)).toEqual({
      kcal: 195,
      proteinG: 4,
      carbsG: 42.3,
      fatG: 0.4,
    });
  });

  it('builds suggestions from catalog ingredients and exposes their source records', () => {
    expect(MEAL_SUGGESTIONS).toHaveLength(3);
    for (const food of FOOD_CATALOG) {
      expect(food.fdcIds.length).toBeGreaterThan(0);
    }
    expect(MEAL_SUGGESTIONS[0].ingredients.map(({ food }) => food.id)).toContain('chicken-breast-roasted');
  });

  it.each([0, -1, 2001, Number.NaN])('rejects invalid portion %s', (portion) => {
    expect(() => calculateFoodNutrition(FOOD_CATALOG[0], portion)).toThrow(RangeError);
  });
});
