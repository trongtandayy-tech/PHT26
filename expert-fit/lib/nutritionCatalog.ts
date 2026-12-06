export interface Nutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface FoodItem {
  id: string;
  name: string;
  description: string;
  defaultPortionG: number;
  nutrientsPer100g: Nutrients;
  fdcIds: number[];
  isRecipe: boolean;
}

interface BaseFood extends FoodItem {
  isRecipe: false;
  fdcIds: [number];
}

interface RecipeDefinition {
  id: string;
  name: string;
  description: string;
  ingredients: { foodId: string; grams: number }[];
}

const BASE_FOODS: BaseFood[] = [
  {
    id: 'rice-white-cooked',
    name: 'Cơm trắng nấu chín',
    description: 'Mẫu tham khảo: gạo trắng hạt dài, nấu chín.',
    defaultPortionG: 150,
    nutrientsPer100g: { kcal: 130, proteinG: 2.69, carbsG: 28.17, fatG: 0.28 },
    fdcIds: [168878],
    isRecipe: false,
  },
  {
    id: 'chicken-breast-roasted',
    name: 'Ức gà nướng, bỏ da',
    description: 'Thịt ức gà đã nấu chín; chưa tính dầu hoặc nước sốt thêm.',
    defaultPortionG: 100,
    nutrientsPer100g: { kcal: 165, proteinG: 31.02, carbsG: 0, fatG: 3.57 },
    fdcIds: [171477],
    isRecipe: false,
  },
  {
    id: 'egg-hard-boiled',
    name: 'Trứng gà luộc',
    description: 'Phần ăn được của trứng luộc chín.',
    defaultPortionG: 50,
    nutrientsPer100g: { kcal: 155, proteinG: 12.58, carbsG: 1.12, fatG: 10.61 },
    fdcIds: [173424],
    isRecipe: false,
  },
  {
    id: 'banana-raw',
    name: 'Chuối tươi',
    description: 'Chuối sống, phần ăn được.',
    defaultPortionG: 100,
    nutrientsPer100g: { kcal: 89, proteinG: 1.09, carbsG: 22.84, fatG: 0.33 },
    fdcIds: [173944],
    isRecipe: false,
  },
  {
    id: 'tofu-firm',
    name: 'Đậu phụ chắc',
    description: 'Mẫu tham khảo: đậu phụ chắc làm đông bằng calcium sulfate.',
    defaultPortionG: 120,
    nutrientsPer100g: { kcal: 144, proteinG: 17.27, carbsG: 2.78, fatG: 8.72 },
    fdcIds: [172475],
    isRecipe: false,
  },
  {
    id: 'oats-cooked',
    name: 'Yến mạch nấu với nước',
    description: 'Yến mạch nấu chín; không tính sữa, đường hoặc topping.',
    defaultPortionG: 175,
    nutrientsPer100g: { kcal: 71, proteinG: 2.54, carbsG: 12, fatG: 1.52 },
    fdcIds: [171675],
    isRecipe: false,
  },
  {
    id: 'milk-two-percent',
    name: 'Sữa bò 2% béo',
    description: 'Sữa bò giảm béo; sản phẩm địa phương có thể khác nhãn.',
    defaultPortionG: 200,
    nutrientsPer100g: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 1.98 },
    fdcIds: [171267],
    isRecipe: false,
  },
  {
    id: 'yogurt-low-fat',
    name: 'Sữa chua ít béo, không đường',
    description: 'Mẫu tham khảo từ USDA; kiểm tra nhãn sản phẩm thực tế.',
    defaultPortionG: 170,
    nutrientsPer100g: { kcal: 63, proteinG: 5.25, carbsG: 7.04, fatG: 1.55 },
    fdcIds: [170886],
    isRecipe: false,
  },
  {
    id: 'broccoli-boiled',
    name: 'Bông cải xanh luộc',
    description: 'Bông cải xanh luộc để ráo, không thêm muối hoặc dầu.',
    defaultPortionG: 100,
    nutrientsPer100g: { kcal: 35, proteinG: 2.38, carbsG: 7.18, fatG: 0.41 },
    fdcIds: [169967],
    isRecipe: false,
  },
];

const RECIPES: RecipeDefinition[] = [
  {
    id: 'meal-chicken-rice',
    name: 'Cơm gà và bông cải',
    description: 'Một khẩu phần mẫu, chưa tính dầu, gia vị hoặc nước sốt.',
    ingredients: [
      { foodId: 'rice-white-cooked', grams: 150 },
      { foodId: 'chicken-breast-roasted', grams: 100 },
      { foodId: 'broccoli-boiled', grams: 100 },
    ],
  },
  {
    id: 'meal-oats-milk-banana',
    name: 'Yến mạch, sữa và chuối',
    description: 'Một khẩu phần mẫu; lượng đường hoặc topping chưa được tính.',
    ingredients: [
      { foodId: 'oats-cooked', grams: 175 },
      { foodId: 'milk-two-percent', grams: 200 },
      { foodId: 'banana-raw', grams: 80 },
    ],
  },
  {
    id: 'meal-tofu-egg-rice',
    name: 'Cơm đậu phụ, trứng và rau',
    description: 'Một khẩu phần mẫu, chưa tính dầu chiên hoặc nước sốt.',
    ingredients: [
      { foodId: 'rice-white-cooked', grams: 150 },
      { foodId: 'tofu-firm', grams: 120 },
      { foodId: 'egg-hard-boiled', grams: 50 },
      { foodId: 'broccoli-boiled', grams: 100 },
    ],
  },
];

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function makeRecipe(definition: RecipeDefinition): FoodItem {
  const ingredients = definition.ingredients.map(({ foodId, grams }) => {
    const food = BASE_FOODS.find((candidate) => candidate.id === foodId);
    if (!food) throw new Error(`Unknown recipe ingredient: ${foodId}`);
    return { food, grams };
  });
  const totalGrams = ingredients.reduce((sum, item) => sum + item.grams, 0);
  const totals = ingredients.reduce(
    (sum, { food, grams }) => ({
      kcal: sum.kcal + (food.nutrientsPer100g.kcal * grams) / 100,
      proteinG: sum.proteinG + (food.nutrientsPer100g.proteinG * grams) / 100,
      carbsG: sum.carbsG + (food.nutrientsPer100g.carbsG * grams) / 100,
      fatG: sum.fatG + (food.nutrientsPer100g.fatG * grams) / 100,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );

  return {
    id: definition.id,
    name: definition.name,
    description: definition.description,
    defaultPortionG: totalGrams,
    nutrientsPer100g: {
      kcal: round1((totals.kcal / totalGrams) * 100),
      proteinG: round1((totals.proteinG / totalGrams) * 100),
      carbsG: round1((totals.carbsG / totalGrams) * 100),
      fatG: round1((totals.fatG / totalGrams) * 100),
    },
    fdcIds: [...new Set(ingredients.flatMap(({ food }) => food.fdcIds))],
    isRecipe: true,
  };
}

export const FOOD_CATALOG: FoodItem[] = [...BASE_FOODS, ...RECIPES.map(makeRecipe)];
export const MEAL_SUGGESTIONS = RECIPES.map(({ id, name, description, ingredients }) => ({
  id,
  name,
  description,
  ingredients: ingredients.map(({ foodId, grams }) => ({
    food: BASE_FOODS.find((food) => food.id === foodId)!,
    grams,
  })),
}));

const FOODS_BY_ID = new Map(FOOD_CATALOG.map((food) => [food.id, food]));

export function getFoodById(id: string): FoodItem | undefined {
  return FOODS_BY_ID.get(id);
}

export function calculateFoodNutrition(food: FoodItem, portionG: number): Nutrients {
  if (!Number.isFinite(portionG) || portionG <= 0 || portionG > 2000) {
    throw new RangeError('Portion must be between 0 and 2000 grams');
  }
  return {
    kcal: round1((food.nutrientsPer100g.kcal * portionG) / 100),
    proteinG: round1((food.nutrientsPer100g.proteinG * portionG) / 100),
    carbsG: round1((food.nutrientsPer100g.carbsG * portionG) / 100),
    fatG: round1((food.nutrientsPer100g.fatG * portionG) / 100),
  };
}
