import type { DealStats } from "../shared/types";
import { DISCOUNT, SALE_FREQUENCY } from "../shared/constants";

interface ReasonInputs {
  discountPercent: number | null;
  currentPrice: number | null;
  stats: DealStats;
  confidence: "low" | "medium" | "high";
  thresholdDeepDiscount: number;
  thresholdHistoric: number;
}

/**
 * Generates 2–4 plain-language bullet reasons that map to scoring factors.
 * Each bullet is short, concrete, and avoids filler language.
 */
export function buildReasonList(inputs: ReasonInputs): string[] {
  const reasons: string[] = [];
  const { discountPercent, currentPrice, stats, confidence, thresholdDeepDiscount, thresholdHistoric } = inputs;
  const { observedLowestPrice, observedAverageDiscount, recentSaleFrequency, snapshotCount, daysSinceBestObservedDeal } = stats;

  // Reason 1 — Discount depth
  if (discountPercent === null) {
    reasons.push("No discount detected — this appears to be full price.");
  } else if (discountPercent >= thresholdHistoric) {
    reasons.push(`${discountPercent}% off is a historic-tier discount for this title.`);
  } else if (discountPercent >= thresholdDeepDiscount) {
    reasons.push(`${discountPercent}% off qualifies as a deep discount.`);
  } else if (discountPercent > DISCOUNT.NONE_MAX) {
    reasons.push(`${discountPercent}% off is a modest discount — not particularly deep.`);
  } else {
    reasons.push("No meaningful discount right now — full or near-full price.");
  }

  // Reason 2 — Price vs observed low
  if (currentPrice !== null && observedLowestPrice !== null && snapshotCount >= 2) {
    const diff = currentPrice - observedLowestPrice;
    const pct = (diff / observedLowestPrice) * 100;
    if (diff <= 0) {
      reasons.push("This matches or beats the lowest price recorded locally.");
    } else if (pct <= 5) {
      reasons.push("Within 5% of the lowest price seen in local history.");
    } else if (pct <= 20) {
      reasons.push(`Currently ${pct.toFixed(0)}% above the local price low — decent, but better prices have been seen.`);
    } else {
      reasons.push(`Priced ${pct.toFixed(0)}% above the local observed low — a deeper sale has happened before.`);
    }
  }

  // Reason 3 — Sale frequency
  if (recentSaleFrequency !== null && snapshotCount >= 3) {
    if (recentSaleFrequency >= SALE_FREQUENCY.FREQUENT_THRESHOLD) {
      reasons.push("This title goes on sale frequently — waiting is a low-risk strategy.");
    } else if (recentSaleFrequency <= SALE_FREQUENCY.RARE_THRESHOLD) {
      reasons.push("Deep discounts on this title are rare — this opportunity may not return soon.");
    } else {
      reasons.push("Discount frequency is moderate — a better sale is possible but not guaranteed.");
    }
  }

  // Reason 4 — Average discount comparison
  if (observedAverageDiscount !== null && discountPercent !== null && snapshotCount >= 3) {
    const delta = discountPercent - observedAverageDiscount;
    if (delta >= 10) {
      reasons.push(`Current discount is ${delta.toFixed(0)}% deeper than the average observed sale.`);
    } else if (delta <= -10) {
      reasons.push(`Historically, this game has been discounted more deeply (avg ${observedAverageDiscount.toFixed(0)}%).`);
    }
  }

  // Reason — Recency of best deal
  if (daysSinceBestObservedDeal !== null && daysSinceBestObservedDeal < 30 && snapshotCount >= 2) {
    reasons.push(`A similar or better deal was seen only ${daysSinceBestObservedDeal} days ago.`);
  }

  // Reason — Low data fallback
  if (snapshotCount < 3) {
    reasons.push(
      snapshotCount === 0
        ? "Tracking started today. Recommendations will improve as more snapshots are collected."
        : `Only ${snapshotCount} price snapshot${snapshotCount === 1 ? "" : "s"} stored — confidence is still building.`
    );
  }

  // Confidence note for low-data medium confidence
  if (confidence === "low" && snapshotCount >= 1) {
    reasons.push("Limited local data — treat this as a provisional signal, not a firm recommendation.");
  }

  // Trim to max 4 bullets, preserving the most informative ones
  return reasons.slice(0, 4);
}
