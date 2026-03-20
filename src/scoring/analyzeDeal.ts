import type { GameObservation, DealAnalysis, DealStats, UserThresholds } from "../shared/types";
import {
  SCORE_BANDS,
  LABELS,
  SCORE_WEIGHTS,
  DISCOUNT,
  SALE_FREQUENCY,
  RECENCY_WINDOW_DAYS,
} from "../shared/constants";
import { buildConfidence } from "./confidence";
import { buildReasonList } from "./reasons";

// ─── Pure stat helpers ────────────────────────────────────────────────────────

export function computeObservedLow(observations: GameObservation[]): number | null {
  const prices = observations
    .map((o) => o.currentPrice)
    .filter((p): p is number => p !== null && p > 0);
  return prices.length > 0 ? Math.min(...prices) : null;
}

export function computeAverageDiscount(observations: GameObservation[]): number | null {
  const discounts = observations
    .map((o) => o.discountPercent)
    .filter((d): d is number => d !== null && d > 0);
  if (discounts.length === 0) return null;
  return discounts.reduce((a, b) => a + b, 0) / discounts.length;
}

/**
 * Estimates how many distinct sale events occurred per 30-day window.
 * A new "sale event" is counted when a discounted snapshot appears after
 * at least 14 days without a discount.
 */
export function estimateSaleFrequency(observations: GameObservation[]): number | null {
  if (observations.length < 2) return null;

  const sorted = [...observations].sort(
    (a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime()
  );

  let saleEvents = 0;
  let lastSaleTime: number | null = null;
  const SALE_GAP_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

  for (const obs of sorted) {
    if (obs.discountPercent !== null && obs.discountPercent > DISCOUNT.NONE_MAX) {
      const t = new Date(obs.observedAt).getTime();
      if (lastSaleTime === null || t - lastSaleTime > SALE_GAP_MS) {
        saleEvents++;
        lastSaleTime = t;
      }
    }
  }

  const spanMs =
    new Date(sorted[sorted.length - 1].observedAt).getTime() -
    new Date(sorted[0].observedAt).getTime();
  const spanDays = spanMs / (24 * 60 * 60 * 1000);
  if (spanDays < 14) return null;

  // Normalise to events per 30 days
  return (saleEvents / spanDays) * 30;
}

export function estimatePriceVolatility(observations: GameObservation[]): number {
  const prices = observations
    .map((o) => o.currentPrice)
    .filter((p): p is number => p !== null && p > 0);
  if (prices.length < 2) return 0;
  const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
  const variance = prices.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / prices.length;
  return Math.sqrt(variance) / mean; // coefficient of variation
}

/** Days since we last saw a discount >= threshold. Returns null if never seen. */
export function daysSinceBestDeal(
  observations: GameObservation[],
  thresholdPct: number
): number | null {
  const qualifying = observations.filter(
    (o) => o.discountPercent !== null && o.discountPercent >= thresholdPct
  );
  if (qualifying.length === 0) return null;
  const latest = Math.max(...qualifying.map((o) => new Date(o.observedAt).getTime()));
  return (Date.now() - latest) / (24 * 60 * 60 * 1000);
}

export function normalizePrice(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.,]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

export function inferDiscount(current: number | null, base: number | null): number | null {
  if (current === null || base === null || base <= 0 || current >= base) return null;
  return Math.round(((base - current) / base) * 100);
}

// ─── Scoring engine ───────────────────────────────────────────────────────────

function scoreDiscountDepth(discountPercent: number | null, thresholdDeep: number, thresholdHistoric: number): number {
  if (discountPercent === null || discountPercent <= DISCOUNT.NONE_MAX) return 0;
  if (discountPercent >= thresholdHistoric) return SCORE_WEIGHTS.DISCOUNT_DEPTH_MAX;
  if (discountPercent >= thresholdDeep) {
    // Linear interpolation between deep and historic
    const t = (discountPercent - thresholdDeep) / (thresholdHistoric - thresholdDeep);
    return Math.round(20 + t * 15);
  }
  // Modest discount: 1–19 points
  const t = (discountPercent - DISCOUNT.NONE_MAX) / (thresholdDeep - DISCOUNT.NONE_MAX);
  return Math.round(t * 19);
}

function scoreLocalLow(currentPrice: number | null, observedLow: number | null, snapshotCount: number): number {
  if (currentPrice === null || observedLow === null || snapshotCount < 2) return 0;
  const diff = currentPrice - observedLow;
  if (diff <= 0) return SCORE_WEIGHTS.LOCAL_LOW_MAX; // at or below observed low
  const pctAbove = diff / observedLow;
  if (pctAbove <= 0.05) return 20;
  if (pctAbove <= 0.15) return 10;
  if (pctAbove <= 0.30) return 0;
  if (pctAbove <= 0.50) return -10;
  return SCORE_WEIGHTS.LOCAL_LOW_MIN;
}

function scoreSaleFrequency(freq: number | null): number {
  if (freq === null) return 0;
  if (freq >= SALE_FREQUENCY.FREQUENT_THRESHOLD) {
    // Frequent sales — penalise (waiting is easy)
    const excess = freq - SALE_FREQUENCY.FREQUENT_THRESHOLD;
    return Math.max(SCORE_WEIGHTS.SALE_RARITY_MIN, Math.round(-excess * 25));
  }
  if (freq <= SALE_FREQUENCY.RARE_THRESHOLD) {
    // Rare sales — reward (opportunity cost of waiting is high)
    return SCORE_WEIGHTS.SALE_RARITY_MAX;
  }
  // Moderate — linear interpolation from 0 to max
  const t = 1 - (freq - SALE_FREQUENCY.RARE_THRESHOLD) / (SALE_FREQUENCY.FREQUENT_THRESHOLD - SALE_FREQUENCY.RARE_THRESHOLD);
  return Math.round(t * 10);
}

function scoreRecency(daysSinceBest: number | null, windowDays: number): number {
  if (daysSinceBest === null) return 0;
  if (daysSinceBest < 14) return SCORE_WEIGHTS.RECENCY_MIN; // better deal very recent
  if (daysSinceBest < 30) return -8;
  if (daysSinceBest < windowDays) return 0;
  return SCORE_WEIGHTS.RECENCY_MAX; // no deep deal recently
}

function scoreConfidenceModifier(confidence: "low" | "medium" | "high"): number {
  if (confidence === "high") return SCORE_WEIGHTS.CONFIDENCE_MAX;
  if (confidence === "medium") return 0;
  return SCORE_WEIGHTS.CONFIDENCE_MIN;
}

function deriveLabel(score: number): string {
  if (score >= SCORE_BANDS.GREAT) return LABELS.GREAT;
  if (score >= SCORE_BANDS.GOOD) return LABELS.GOOD;
  if (score >= SCORE_BANDS.DECENT) return LABELS.DECENT;
  if (score >= SCORE_BANDS.WAIT) return LABELS.WAIT;
  return LABELS.SKIP;
}

function deriveSummary(
  score: number,
  confidence: "low" | "medium" | "high",
  snapshotCount: number,
  discountPercent: number | null
): string {
  if (snapshotCount === 0) {
    return "Tracking started today. Recommendations will improve as more price snapshots are collected.";
  }
  if (confidence === "low" && snapshotCount < 3) {
    return `Limited history (${snapshotCount} snapshot${snapshotCount === 1 ? "" : "s"}) — treat this as a provisional signal.`;
  }
  if (score >= SCORE_BANDS.GREAT) {
    return "This is near the best price seen for this title, and similarly deep discounts appear rare.";
  }
  if (score >= SCORE_BANDS.GOOD) {
    return "A solid deal with good historical context — buying now carries low regret risk.";
  }
  if (score >= SCORE_BANDS.DECENT) {
    return "The current discount looks decent, but this game has been cheaper or more frequently discounted before.";
  }
  if (score >= SCORE_BANDS.WAIT) {
    return "A better sale is likely. Patience is the recommended play here.";
  }
  if (discountPercent === null || discountPercent <= DISCOUNT.NONE_MAX) {
    return "No meaningful discount right now. Add to your watchlist and revisit later.";
  }
  return "The data suggests this is not the right time. Wait for a stronger deal.";
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export function analyzeDeal(
  observations: GameObservation[],
  current: {
    currentPrice: number | null;
    basePrice: number | null;
    discountPercent: number | null;
  },
  thresholds: Pick<UserThresholds, "deepDiscountMin" | "historicDiscountMin" | "recentSaleWindowDays">
): DealAnalysis {
  const snapshotCount = observations.length;
  const hasValidPrice = current.currentPrice !== null && current.currentPrice > 0;

  // Resolve discount — prefer explicit, fall back to inferred
  const discountPercent =
    current.discountPercent ??
    inferDiscount(current.currentPrice, current.basePrice);

  const observedLow = computeObservedLow(observations);
  const observedAvgDiscount = computeAverageDiscount(observations);
  const saleFreq = estimateSaleFrequency(observations);
  const daysBest = daysSinceBestDeal(observations, thresholds.deepDiscountMin);

  const stats: DealStats = {
    snapshotCount,
    observedLowestPrice: observedLow,
    observedAverageDiscount: observedAvgDiscount,
    recentSaleFrequency: saleFreq,
    daysSinceBestObservedDeal: daysBest,
  };

  const confidence = buildConfidence(observations, hasValidPrice);

  // Component scores
  const s1 = scoreDiscountDepth(discountPercent, thresholds.deepDiscountMin, thresholds.historicDiscountMin);
  const s2 = scoreLocalLow(current.currentPrice, observedLow, snapshotCount);
  const s3 = scoreSaleFrequency(saleFreq);
  const s4 = scoreRecency(daysBest, thresholds.recentSaleWindowDays);
  const s5 = scoreConfidenceModifier(confidence);

  const raw = s1 + s2 + s3 + s4 + s5;
  const score = Math.max(0, Math.min(100, raw));

  const label = deriveLabel(score);
  const summary = deriveSummary(score, confidence, snapshotCount, discountPercent);

  const reasons = buildReasonList({
    discountPercent,
    currentPrice: current.currentPrice,
    stats,
    confidence,
    thresholdDeepDiscount: thresholds.deepDiscountMin,
    thresholdHistoric: thresholds.historicDiscountMin,
  });

  return { score, label, confidence, summary, reasons, stats };
}
