import type { GameObservation } from "../shared/types";
import { CONFIDENCE_THRESHOLDS } from "../shared/constants";

/**
 * Derives a confidence tier from the number of historical snapshots
 * and whether a valid price was extracted.
 */
export function buildConfidence(
  observations: GameObservation[],
  hasValidPrice: boolean
): "low" | "medium" | "high" {
  if (!hasValidPrice) return "low";
  const n = observations.length;
  if (n >= CONFIDENCE_THRESHOLDS.HIGH_SNAPSHOT_MIN) return "high";
  if (n >= CONFIDENCE_THRESHOLDS.MEDIUM_SNAPSHOT_MIN) return "medium";
  return "low";
}
