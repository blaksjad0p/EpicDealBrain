// Core data models for Epic Deal Brain

export interface GameObservation {
  gameKey: string;
  title: string;
  edition: string | null;
  url: string;
  currentPrice: number | null;
  basePrice: number | null;
  discountPercent: number | null;
  currency: string | null;
  availability: string | null;
  observedAt: string; // ISO 8601
}

export interface GameHistory {
  gameKey: string;
  title: string;
  observations: GameObservation[];
  watched: boolean;
  owned: boolean;
}

export interface DealStats {
  snapshotCount: number;
  observedLowestPrice: number | null;
  observedAverageDiscount: number | null;
  recentSaleFrequency: number | null;   // sales per 30 days (estimated)
  daysSinceBestObservedDeal: number | null;
}

export interface DealAnalysis {
  score: number;                         // 0–100
  label: string;
  confidence: "low" | "medium" | "high";
  summary: string;
  reasons: string[];                     // 2–4 plain-language bullets
  stats: DealStats;
}

export interface ExtractedOffer {
  title: string | null;
  edition: string | null;
  currentPrice: number | null;
  basePrice: number | null;
  discountPercent: number | null;
  currency: string | null;
  availability: string | null;
  slug: string;
}

export interface UserThresholds {
  deepDiscountMin: number;         // % — default 40
  historicDiscountMin: number;     // % — default 60
  frequentSalePenaltyThreshold: number; // sales/30d above which to penalize
  recentSaleWindowDays: number;    // days — default 90
  panelPosition: "inline" | "floating";
}
