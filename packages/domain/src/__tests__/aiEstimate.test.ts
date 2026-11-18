import { describe, expect, it } from 'vitest';
import { computeOverallConfidence, normalizeAiEstimate, stripEstimateCalories } from '..';

describe('computeOverallConfidence', () => {
  it('is null with no items', () => {
    expect(computeOverallConfidence([])).toBeNull();
  });

  it('follows the item carrying most of the protein', () => {
    expect(computeOverallConfidence([{ protein_g: 46, confidence: 'medium' }, { protein_g: 3, confidence: 'high' }])).toBe('medium');
    expect(computeOverallConfidence([{ protein_g: 30, confidence: 'low' }, { protein_g: 3, confidence: 'high' }])).toBe('low');
  });

  it('ignores negligible uncertain items', () => {
    expect(computeOverallConfidence([{ protein_g: 46, confidence: 'high' }, { protein_g: 0, confidence: 'low' }])).toBe('high');
    expect(computeOverallConfidence([{ protein_g: 46, confidence: 'high' }, { protein_g: 2, confidence: 'low' }])).toBe('high');
  });

  it('adds up many small uncertain items', () => {
    const items = [
      { protein_g: 10, confidence: 'low' as const },
      { protein_g: 10, confidence: 'low' as const },
      { protein_g: 10, confidence: 'low' as const },
      { protein_g: 40, confidence: 'high' as const },
    ];
    expect(computeOverallConfidence(items)).toBe('low');
  });

  it('treats unrated items as medium', () => {
    expect(computeOverallConfidence([{ protein_g: 20, confidence: null }])).toBe('medium');
  });

  it('uses the least certain item when nothing has protein', () => {
    expect(computeOverallConfidence([{ protein_g: 0, confidence: 'high' }, { protein_g: 0, confidence: 'low' }])).toBe('low');
  });
});

describe('normalizeAiEstimate calories', () => {
  const meal = {
    is_food: true,
    items: [
      {
        name: 'Chicken',
        portion_description: '1 breast',
        estimated_weight_g: 150,
        protein_g: 40,
        calories_kcal: 250,
        confidence: 'high',
        uncertainty_reasons: [],
      },
    ],
    total_protein_g: 40,
    total_calories_kcal: 250,
    overall_confidence: 'high',
    review_notes: [],
    needs_clarification: false,
    clarification_question: null,
  };

  it('keeps a meal-level calorie estimate', () => {
    expect(normalizeAiEstimate(meal)?.total_calories_kcal).toBe(250);
    expect(normalizeAiEstimate(meal)?.items[0]?.calories_kcal).toBe(250);
  });

  it('sums item calories when the meal total is missing', () => {
    expect(normalizeAiEstimate({ ...meal, total_calories_kcal: null })?.total_calories_kcal).toBe(250);
  });

  it('strips calories when they were not requested', () => {
    const stripped = stripEstimateCalories(normalizeAiEstimate(meal)!);
    expect(stripped.total_calories_kcal).toBeNull();
    expect(stripped.items[0]?.calories_kcal).toBeNull();
  });
});
