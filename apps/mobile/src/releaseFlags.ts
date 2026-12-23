/**
 * Launch flags. Flip only after evaluating the feature.
 * Overview insights are on. Extra insight surfaces, Fits Both, and moving
 * Feedback into Profile stay off so existing navigation and protein-only flow stay put.
 */
export const releaseFlags = {
  overviewInsights: true,
  homeInsights: false,
  trendsInsights: false,
  foodsInsights: false,
  fitsBoth: false,
  feedbackInProfile: false,
} as const;
