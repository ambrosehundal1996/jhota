/**
 * Display-only food names. The stored log name and protein grams stay unchanged.
 * Grouping uses this text only for name-only entries (no catalog or custom id).
 */

const COMPOUND_FOODS = [
  'fried rice',
  'fried egg',
  'fried eggs',
  'baked beans',
  'scrambled egg',
  'scrambled eggs',
  'cottage cheese',
  'cream cheese',
  'protein shake',
  'protein powder',
  'greek yogurt',
];

const LEADING_PREP =
  /^(grilled|baked|roasted|steamed|boiled|poached|sauteed|sautéed|pan-seared|smoked|cooked|raw|shredded|flaked|diced|sliced|chopped)\s+/i;

function cleanup(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Short name for UI. Falls back to the original text when stripping would erase it. */
export function displayFoodName(raw: string): string {
  const original = cleanup(raw);
  if (!original) return 'Meal';

  let name = cleanup((original.split(/[·•|]/)[0] ?? original).replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' '));
  name = name.replace(/\babout\b/gi, ' ');
  name = name.replace(
    /\b\d+([./]\d+)?\s*(g|grams?|kg|oz|ml|l|lb|lbs|cup|cups|tbsp|tsp|scoop|scoops|slice|slices|piece|pieces|serving|servings)\b/gi,
    ' ',
  );
  name = cleanup(name).replace(/^cow'?s\s+/i, '');

  const lower = name.toLowerCase();
  const keepCompound = COMPOUND_FOODS.some(food => lower === food || lower.startsWith(`${food} `));
  if (!keepCompound) name = name.replace(LEADING_PREP, '');
  name = cleanup(name).replace(/^[\s,.-]+|[\s,.-]+$/g, '');

  if (name.length < 2) {
    const fallback = cleanup((original.split(/[·•|]/)[0] ?? original).replace(/\([^)]*\)/g, ' '));
    name = fallback || original;
  }

  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Key for grouping equivalent name-only logs. Catalog ids must not use this. */
export function normalizedFoodKey(raw: string): string {
  return displayFoodName(raw).toLowerCase();
}
