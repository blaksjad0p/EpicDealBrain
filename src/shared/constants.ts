// Centralised thresholds — no magic numbers in business logic

export const SCORE_BANDS = {
  GREAT: 85,
  GOOD: 70,
  DECENT: 50,
  WAIT: 30,
} as const;

export const LABELS: Record<string, string> = {
  GREAT: "Great buy now",
  GOOD: "Good deal",
  DECENT: "Decent — wait is reasonable",
  WAIT: "Wait for a better sale",
  SKIP: "Skip unless you want it now",
};

export const CONFIDENCE_THRESHOLDS = {
  HIGH_SNAPSHOT_MIN: 8,
  MEDIUM_SNAPSHOT_MIN: 3,
} as const;

export const DISCOUNT = {
  DEEP_MIN: 40,           // % — qualifies as a deep discount
  HISTORIC_MIN: 60,       // % — qualifies as historic-tier
  NONE_MAX: 5,            // % — effectively not on sale
} as const;

export const SALE_FREQUENCY = {
  FREQUENT_THRESHOLD: 0.8, // sales per 30 days — above this, penalise
  RARE_THRESHOLD: 0.2,     // sales per 30 days — below this, reward
} as const;

export const RECENCY_WINDOW_DAYS = 90;  // days to look back for "recent" discounts

export const SCORE_WEIGHTS = {
  DISCOUNT_DEPTH_MAX: 35,
  LOCAL_LOW_MAX: 25,
  LOCAL_LOW_MIN: -20,
  SALE_RARITY_MAX: 20,
  SALE_RARITY_MIN: -20,
  RECENCY_MAX: 10,
  RECENCY_MIN: -15,
  CONFIDENCE_MAX: 10,
  CONFIDENCE_MIN: -10,
} as const;

export const STORAGE_KEY_PREFIX = "edb_game_";
export const STORAGE_THRESHOLDS_KEY = "edb_thresholds";
export const MAX_OBSERVATIONS_PER_GAME = 120;
export const PANEL_ID = "epic-deal-brain-panel";
export const DEBOUNCE_MS = 600;
export const PRODUCT_PATH_REGEX = /\/store\/en-US\/p\//;
