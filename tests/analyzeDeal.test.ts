import {
  analyzeDeal,
  computeObservedLow,
  computeAverageDiscount,
  estimateSaleFrequency,
  inferDiscount,
  normalizePrice,
  daysSinceBestDeal,
} from "../src/scoring/analyzeDeal";
import type { GameObservation } from "../src/shared/types";

const DEFAULT_THRESHOLDS = {
  deepDiscountMin: 40,
  historicDiscountMin: 60,
  recentSaleWindowDays: 90,
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeObs(overrides: Partial<GameObservation> = {}): GameObservation {
  return {
    gameKey: "test-game",
    title: "Test Game",
    edition: null,
    url: "https://store.epicgames.com/store/en-US/p/test-game",
    currentPrice: 29.99,
    basePrice: 59.99,
    discountPercent: 50,
    currency: "USD",
    availability: "Buy Now",
    observedAt: new Date().toISOString(),
    ...overrides,
  };
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

// ── normalizePrice ────────────────────────────────────────────────────────────

describe("normalizePrice", () => {
  it("parses a plain USD string", () => {
    expect(normalizePrice("$29.99")).toBe(29.99);
  });
  it("parses a string with comma decimal", () => {
    expect(normalizePrice("29,99")).toBe(29.99);
  });
  it("strips currency symbols", () => {
    expect(normalizePrice("€49.99")).toBe(49.99);
  });
  it("returns null for non-numeric input", () => {
    expect(normalizePrice("Free")).toBeNull();
  });
  it("returns null for empty string", () => {
    expect(normalizePrice("")).toBeNull();
  });
});

// ── inferDiscount ─────────────────────────────────────────────────────────────

describe("inferDiscount", () => {
  it("correctly infers 50% discount", () => {
    expect(inferDiscount(29.99, 59.99)).toBe(50);
  });
  it("returns null if prices are equal", () => {
    expect(inferDiscount(59.99, 59.99)).toBeNull();
  });
  it("returns null if current > base", () => {
    expect(inferDiscount(70, 60)).toBeNull();
  });
  it("returns null if basePrice is null", () => {
    expect(inferDiscount(29.99, null)).toBeNull();
  });
  it("returns null if currentPrice is null", () => {
    expect(inferDiscount(null, 59.99)).toBeNull();
  });
  it("returns null if basePrice is zero", () => {
    expect(inferDiscount(0, 0)).toBeNull();
  });
});

// ── computeObservedLow ────────────────────────────────────────────────────────

describe("computeObservedLow", () => {
  it("returns null for empty observations", () => {
    expect(computeObservedLow([])).toBeNull();
  });
  it("returns the lowest price", () => {
    const obs = [
      makeObs({ currentPrice: 39.99 }),
      makeObs({ currentPrice: 19.99 }),
      makeObs({ currentPrice: 29.99 }),
    ];
    expect(computeObservedLow(obs)).toBe(19.99);
  });
  it("ignores null prices", () => {
    const obs = [makeObs({ currentPrice: null }), makeObs({ currentPrice: 29.99 })];
    expect(computeObservedLow(obs)).toBe(29.99);
  });
  it("ignores zero prices", () => {
    const obs = [makeObs({ currentPrice: 0 }), makeObs({ currentPrice: 14.99 })];
    expect(computeObservedLow(obs)).toBe(14.99);
  });
});

// ── computeAverageDiscount ────────────────────────────────────────────────────

describe("computeAverageDiscount", () => {
  it("returns null for empty observations", () => {
    expect(computeAverageDiscount([])).toBeNull();
  });
  it("correctly averages discounts", () => {
    const obs = [
      makeObs({ discountPercent: 40 }),
      makeObs({ discountPercent: 60 }),
    ];
    expect(computeAverageDiscount(obs)).toBe(50);
  });
  it("ignores zero and null discounts", () => {
    const obs = [
      makeObs({ discountPercent: 0 }),
      makeObs({ discountPercent: null }),
      makeObs({ discountPercent: 50 }),
    ];
    expect(computeAverageDiscount(obs)).toBe(50);
  });
});

// ── estimateSaleFrequency ─────────────────────────────────────────────────────

describe("estimateSaleFrequency", () => {
  it("returns null for fewer than 2 observations", () => {
    expect(estimateSaleFrequency([makeObs()])).toBeNull();
  });
  it("returns null when span < 14 days", () => {
    const obs = [
      makeObs({ observedAt: daysAgo(5), discountPercent: 50 }),
      makeObs({ observedAt: daysAgo(2), discountPercent: 50 }),
    ];
    expect(estimateSaleFrequency(obs)).toBeNull();
  });
  it("detects a single sale event over 60 days", () => {
    const obs = [
      makeObs({ observedAt: daysAgo(60), discountPercent: 50 }),
      makeObs({ observedAt: daysAgo(55), discountPercent: 50 }),
      makeObs({ observedAt: daysAgo(1), discountPercent: 0 }),
    ];
    const freq = estimateSaleFrequency(obs);
    // 1 event over ~60 days ≈ 0.5 per 30 days
    expect(freq).not.toBeNull();
    expect(freq!).toBeGreaterThan(0);
    expect(freq!).toBeLessThan(1);
  });
  it("detects frequent sales correctly", () => {
    // Two separate sale events each ~15 days apart over 30 days
    const obs = [
      makeObs({ observedAt: daysAgo(30), discountPercent: 50 }),
      makeObs({ observedAt: daysAgo(15), discountPercent: 50 }),
      makeObs({ observedAt: daysAgo(1), discountPercent: 0 }),
    ];
    const freq = estimateSaleFrequency(obs);
    expect(freq).not.toBeNull();
    expect(freq!).toBeGreaterThan(1); // > 1 sale per 30 days
  });
});

// ── daysSinceBestDeal ─────────────────────────────────────────────────────────

describe("daysSinceBestDeal", () => {
  it("returns null when no qualifying deal found", () => {
    const obs = [makeObs({ discountPercent: 20 })];
    expect(daysSinceBestDeal(obs, 40)).toBeNull();
  });
  it("returns approximate days since last qualifying deal", () => {
    const obs = [makeObs({ observedAt: daysAgo(45), discountPercent: 50 })];
    const days = daysSinceBestDeal(obs, 40);
    expect(days).not.toBeNull();
    expect(Math.round(days!)).toBe(45);
  });
});

// ── analyzeDeal ───────────────────────────────────────────────────────────────

describe("analyzeDeal", () => {
  it("returns low confidence with no history", () => {
    const result = analyzeDeal(
      [],
      { currentPrice: 29.99, basePrice: 59.99, discountPercent: 50 },
      DEFAULT_THRESHOLDS
    );
    expect(result.confidence).toBe("low");
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("produces a high score for a rare, deep discount at observed low", () => {
    // Many snapshots, mostly full price — rare sale, current price is the lowest
    const obs = Array.from({ length: 10 }, (_, i) =>
      makeObs({
        observedAt: daysAgo(300 - i * 30),
        currentPrice: 59.99,
        discountPercent: 0,
        basePrice: 59.99,
      })
    );
    const result = analyzeDeal(
      obs,
      { currentPrice: 17.99, basePrice: 59.99, discountPercent: 70 },
      DEFAULT_THRESHOLDS
    );
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.confidence).toBe("high");
  });

  it("produces a low score for full-price with rich history of discounts", () => {
    const obs = Array.from({ length: 10 }, (_, i) =>
      makeObs({
        observedAt: daysAgo(300 - i * 25),
        currentPrice: 14.99,
        discountPercent: 75,
        basePrice: 59.99,
      })
    );
    const result = analyzeDeal(
      obs,
      { currentPrice: 59.99, basePrice: 59.99, discountPercent: 0 },
      DEFAULT_THRESHOLDS
    );
    expect(result.score).toBeLessThan(50);
  });

  it("score is always in range 0–100", () => {
    const extremeObs = Array.from({ length: 15 }, (_, i) =>
      makeObs({ observedAt: daysAgo(i * 20), discountPercent: 80, currentPrice: 5.99 })
    );
    const r1 = analyzeDeal(extremeObs, { currentPrice: 5.99, basePrice: 59.99, discountPercent: 90 }, DEFAULT_THRESHOLDS);
    const r2 = analyzeDeal([], { currentPrice: 59.99, basePrice: 59.99, discountPercent: 0 }, DEFAULT_THRESHOLDS);
    expect(r1.score).toBeGreaterThanOrEqual(0);
    expect(r1.score).toBeLessThanOrEqual(100);
    expect(r2.score).toBeGreaterThanOrEqual(0);
    expect(r2.score).toBeLessThanOrEqual(100);
  });

  it("always returns at least one reason", () => {
    const result = analyzeDeal(
      [],
      { currentPrice: 29.99, basePrice: 59.99, discountPercent: 50 },
      DEFAULT_THRESHOLDS
    );
    expect(result.reasons.length).toBeGreaterThanOrEqual(1);
    expect(result.reasons.length).toBeLessThanOrEqual(4);
  });

  it("returns 'high' confidence with 8+ snapshots and a valid price", () => {
    const obs = Array.from({ length: 10 }, (_, i) =>
      makeObs({ observedAt: daysAgo(i * 20) })
    );
    const result = analyzeDeal(
      obs,
      { currentPrice: 29.99, basePrice: 59.99, discountPercent: 50 },
      DEFAULT_THRESHOLDS
    );
    expect(result.confidence).toBe("high");
  });

  it("summary is a non-empty string", () => {
    const result = analyzeDeal(
      [],
      { currentPrice: 29.99, basePrice: 59.99, discountPercent: 50 },
      DEFAULT_THRESHOLDS
    );
    expect(result.summary).toBeTruthy();
    expect(typeof result.summary).toBe("string");
  });

  it("stats include snapshotCount matching observations length", () => {
    const obs = [makeObs(), makeObs({ observedAt: daysAgo(30) })];
    const result = analyzeDeal(
      obs,
      { currentPrice: 29.99, basePrice: 59.99, discountPercent: 50 },
      DEFAULT_THRESHOLDS
    );
    expect(result.stats.snapshotCount).toBe(2);
  });

  it("handles null prices gracefully", () => {
    expect(() =>
      analyzeDeal([], { currentPrice: null, basePrice: null, discountPercent: null }, DEFAULT_THRESHOLDS)
    ).not.toThrow();
  });
});
