import { fallbackInsight, type InsightPayload } from '@jota/domain';
import { z } from 'zod';
import { generateValidatedInsight } from '../../lib/ai/generateInsight.js';
import { requireUser } from '../../lib/auth.js';
import { requireActiveEntitlement } from '../../lib/entitlement.js';
import { HttpError } from '../../lib/env.js';
import { handle, json, preflight, readJson } from '../../lib/http.js';
import { loadInsightFacts } from '../../lib/insights/loadStats.js';
import { rateLimit } from '../../lib/rateLimit.js';
import { supabaseAdmin } from '../../lib/supabaseAdmin.js';

const bodySchema = z.object({
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  surface: z.enum(['overview', 'home', 'trends', 'foods']).default('overview'),
  goalChanges: z
    .array(
      z.object({
        effectiveDate: z.string(),
        min: z.number(),
        max: z.number(),
        priorMin: z.number(),
        priorMax: z.number(),
      }),
    )
    .max(40)
    .default([]),
  calorieTargetChanges: z
    .array(
      z.object({
        effectiveDate: z.string(),
        target: z.number().nullable(),
        priorTarget: z.number().nullable(),
      }),
    )
    .max(40)
    .default([]),
});

const inflight = new Map<string, Promise<InsightPayload>>();

function trackingMode(showCalories: boolean): 'protein' | 'protein_calories' {
  return showCalories ? 'protein_calories' : 'protein';
}

function publicInsight(row: {
  status: string;
  category: string | null;
  headline: string;
  message: string;
  evidence: unknown;
  action_type: string | null;
}): InsightPayload {
  return {
    status: row.status === 'insufficient_data' ? 'insufficient_data' : 'success',
    category: (row.category as InsightPayload['category']) ?? null,
    headline: row.headline,
    message: row.message,
    evidenceIds: Array.isArray(row.evidence) ? row.evidence.filter((id): id is string => typeof id === 'string') : [],
    actionType: (row.action_type as InsightPayload['actionType']) ?? null,
  };
}

export const POST = handle(async request => {
  const { userId } = await requireUser(request);
  await requireActiveEntitlement(userId);
  rateLimit(`insight:${userId}`, 8, 60_000);

  const body = bodySchema.parse(await readJson(request));
  if (body.surface !== 'overview') {
    throw new HttpError(404, 'surface_disabled', 'That insight surface is not enabled.');
  }

  const stats = await loadInsightFacts({
    userId,
    today: body.today,
    goalChanges: body.goalChanges,
    calorieTargetChanges: body.calorieTargetChanges,
  });
  const mode = trackingMode(stats.showCalories);
  const db = supabaseAdmin();

  const { data: cached } = await db
    .from('nutrition_insights')
    .select('status, category, headline, message, evidence, action_type, tracking_mode, data_version')
    .eq('user_id', userId)
    .eq('insight_date', stats.today)
    .eq('insight_surface', 'overview')
    .maybeSingle();

  if (
    cached &&
    cached.data_version === stats.dataVersion &&
    cached.tracking_mode === mode &&
    (stats.showCalories || (cached.category !== 'calories' && cached.category !== 'combined'))
  ) {
    return json({ insight: publicInsight(cached), cached: true, source: 'cache' });
  }

  const { data: recent } = await db
    .from('nutrition_insights')
    .select('message, headline')
    .eq('user_id', userId)
    .order('generated_at', { ascending: false })
    .limit(8);

  const recentMessages = (recent ?? []).flatMap(row => [row.message, row.headline].filter(Boolean));
  const lockKey = `${userId}:${stats.today}:overview`;
  const pending = inflight.get(lockKey);
  if (pending) {
    const insight = await pending;
    return json({ insight, cached: false, source: 'shared' });
  }

  const work = (async () => {
    const generated = await generateValidatedInsight({
      facts: stats.facts,
      showCalories: stats.showCalories,
      recentMessages,
    });
    let insight = generated.insight;
    if (!stats.showCalories && (insight.category === 'calories' || insight.category === 'combined')) {
      insight = fallbackInsight(stats.facts.filter(fact => !fact.calorie)) ?? insight;
    }
    const { error } = await db.from('nutrition_insights').upsert(
      {
        user_id: userId,
        insight_date: stats.today,
        category: insight.category,
        headline: insight.headline,
        message: insight.message,
        evidence: insight.evidenceIds,
        action_type: insight.actionType,
        tracking_mode: mode,
        insight_surface: 'overview',
        status: insight.status === 'insufficient_data' ? 'insufficient_data' : generated.source === 'fallback' ? 'fallback' : 'success',
        generated_at: new Date().toISOString(),
        data_version: stats.dataVersion,
      },
      { onConflict: 'user_id,insight_date,insight_surface' },
    );
    if (error) console.warn('[insight] cache write failed', error.message);
    return insight;
  })();

  inflight.set(lockKey, work);
  try {
    const insight = await work;
    return json({ insight, cached: false, source: 'generated' });
  } finally {
    inflight.delete(lockKey);
  }
});

export const OPTIONS = preflight;
