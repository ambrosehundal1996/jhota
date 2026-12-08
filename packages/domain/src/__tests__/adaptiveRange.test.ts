import { describe, expect, it } from 'vitest';
import { adaptiveRangeCaption, computeAdaptiveRange } from '../adaptiveRange';
import type { ProteinRange } from '../types';

const BASE: ProteinRange = { min: 140, max: 160 };

// 2026-12-07 is a Monday; 2026-12-13 is a Sunday.
const MON = '2026-12-07';
const TUE = '2026-12-08';
const WED = '2026-12-09';
const THU = '2026-12-10';
const FRI = '2026-12-11';
const SAT = '2026-12-12';
const SUN = '2026-12-13';

describe('computeAdaptiveRange', () => {
  it('returns base range unchanged when disabled', () => {
    const result = computeAdaptiveRange(TUE, BASE, { [MON]: 100 }, false);
    expect(result.range).toEqual(BASE);
    expect(result.delta).toBe(0);
    expect(result.capped).toBe(false);
    expect(adaptiveRangeCaption(result)).toBeNull();
  });

  it('resets cleanly every Monday regardless of prior week totals', () => {
    const result = computeAdaptiveRange(MON, BASE, { '2026-12-06': 60 }, true);
    expect(result.range).toEqual(BASE);
    expect(result.delta).toBe(0);
    expect(result.daysRemaining).toBe(7);
    expect(result.loggedDays).toBe(0);
  });

  it('spreads a deficit across remaining days of the week', () => {
    // 40g behind after Monday, 6 days left -> +7g (147-167g)
    const tue = computeAdaptiveRange(TUE, BASE, { [MON]: 100 }, true);
    expect(tue.delta).toBe(7);
    expect(tue.range).toEqual({ min: 147, max: 167 });
    expect(tue.weeklyBalance).toBe(-40);
    expect(tue.daysRemaining).toBe(6);
    expect(adaptiveRangeCaption(tue)).toBe('Adjusted +7g · 40g behind this week');

    // Hit 150g on Tuesday (+10g over base) -> balance improves to -30g, 5 days left -> +6g
    const wed = computeAdaptiveRange(WED, BASE, { [MON]: 100, [TUE]: 150 }, true);
    expect(wed.delta).toBe(6);
    expect(wed.range).toEqual({ min: 146, max: 166 });
    expect(wed.weeklyBalance).toBe(-30);
    expect(wed.daysRemaining).toBe(5);

    // Hit 170g on Wednesday (+30g over base) -> balance 0g -> back to base
    const thu = computeAdaptiveRange(THU, BASE, { [MON]: 100, [TUE]: 150, [WED]: 170 }, true);
    expect(thu.delta).toBe(0);
    expect(thu.range).toEqual(BASE);
    expect(adaptiveRangeCaption(thu)).toBeNull();
  });

  it('eases the range down when ahead (two-way banking)', () => {
    // 45g ahead after Monday, 6 days left -> -8g (132-152g)
    const tue = computeAdaptiveRange(TUE, BASE, { [MON]: 185 }, true);
    expect(tue.delta).toBe(-8);
    expect(tue.range).toEqual({ min: 132, max: 152 });
    expect(tue.weeklyBalance).toBe(45);
    expect(adaptiveRangeCaption(tue)).toBe('Adjusted −8g · 45g ahead this week');
  });

  it('skips unlogged prior days instead of treating them as zero', () => {
    // Monday logged 140g, Tuesday unlogged -> Wednesday stays at base
    const wed = computeAdaptiveRange(WED, BASE, { [MON]: 140 }, true);
    expect(wed.loggedDays).toBe(1);
    expect(wed.weeklyBalance).toBe(0);
    expect(wed.delta).toBe(0);
    expect(wed.range).toEqual(BASE);
  });

  it('counts an explicit 0g override as a logged day', () => {
    const tue = computeAdaptiveRange(TUE, BASE, { [MON]: 0 }, true);
    expect(tue.loggedDays).toBe(1);
    expect(tue.weeklyBalance).toBe(-140);
    expect(tue.delta).toBe(23);
    expect(tue.range).toEqual({ min: 163, max: 183 });
  });

  it('caps large deficits at min(25% of base min, 35g)', () => {
    // Mon-Fri averaged 110g (-150g behind), Saturday (2 days left) -> uncapped +75g, capped at +35g
    const sat = computeAdaptiveRange(
      SAT,
      BASE,
      { [MON]: 110, [TUE]: 110, [WED]: 110, [THU]: 110, [FRI]: 110 },
      true,
    );
    expect(sat.delta).toBe(35);
    expect(sat.range).toEqual({ min: 175, max: 195 });
    expect(sat.capped).toBe(true);

    // Small goal (80-100g): 25% cap is +20g
    const small = computeAdaptiveRange(SUN, { min: 80, max: 100 }, { [MON]: 0 }, true);
    expect(small.delta).toBe(20);
    expect(small.range).toEqual({ min: 100, max: 120 });
    expect(small.capped).toBe(true);
  });

  it('floors large surpluses at min(20% of base min, 30g)', () => {
    // Huge surplus on Monday (+160g), Friday (3 days left) -> uncapped -53g, floored at -28g (20% of 140)
    const fri = computeAdaptiveRange(FRI, BASE, { [MON]: 300 }, true);
    expect(fri.delta).toBe(-28);
    expect(fri.range).toEqual({ min: 112, max: 132 });
    expect(fri.capped).toBe(true);

    // Large goal (180-200g): 20% is 36g, so the 30g cap wins
    const large = computeAdaptiveRange(SUN, { min: 180, max: 200 }, { [MON]: 300 }, true);
    expect(large.delta).toBe(-30);
    expect(large.range).toEqual({ min: 150, max: 170 });
    expect(large.capped).toBe(true);
  });

  it('respects mid-week base goal changes via baseRangeForDate', () => {
    // Mon-Wed had base 140g and user hit 140g each day. Thursday user raises base to 160-180g.
    const baseForDate = (d: string): ProteinRange => (d < THU ? { min: 140, max: 160 } : { min: 160, max: 180 });
    const thu = computeAdaptiveRange(THU, { min: 160, max: 180 }, { [MON]: 140, [TUE]: 140, [WED]: 140 }, true, baseForDate);
    expect(thu.weeklyBalance).toBe(0);
    expect(thu.delta).toBe(0);
    expect(thu.range).toEqual({ min: 160, max: 180 });
  });
});
