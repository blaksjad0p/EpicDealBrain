import type { ExtractedOffer } from "../shared/types";
import { normalizePrice, inferDiscount } from "../scoring/analyzeDeal";

/**
 * Selector strategy with fallbacks for Epic Games Store product pages.
 * Epic's DOM structure can change; multiple selectors are tried in order.
 */

function queryText(selectors: string[]): string | null {
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el?.textContent?.trim()) return el.textContent.trim();
  }
  return null;
}

function queryAttr(selectors: string[], attr: string): string | null {
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    const val = el?.getAttribute(attr)?.trim();
    if (val) return val;
  }
  return null;
}

export function extractSlug(): string {
  // /store/en-US/p/<slug> or /store/p/<slug>
  const match = window.location.pathname.match(/\/p\/([^/?#]+)/);
  return match ? match[1].toLowerCase() : window.location.pathname.replace(/\//g, "-").slice(1);
}

export function extractTitle(): string | null {
  return queryText([
    "h1[data-testid='offer-title']",
    "h1[class*='title']",
    "h1[class*='Title']",
    "h1[class*='productTitle']",
    "[class*='offerTitle']",
    "[class*='OfferTitle']",
    "h1",
  ]);
}

export function extractEdition(): string | null {
  return queryText([
    "[data-testid='edition-title']",
    "[class*='editionTitle']",
    "[class*='EditionTitle']",
    "[class*='edition-name']",
  ]);
}

export function extractCurrentPrice(): number | null {
  const raw = queryText([
    "[data-testid='price-value']",
    "[class*='PriceValue']",
    "[class*='priceValue']",
    "[class*='finalPrice']",
    "[class*='FinalPrice']",
    "[class*='current-price']",
    "[class*='CurrentPrice']",
  ]);
  return raw ? normalizePrice(raw) : null;
}

export function extractBasePrice(): number | null {
  const raw = queryText([
    "[data-testid='base-price']",
    "[class*='BasePrice']",
    "[class*='originalPrice']",
    "[class*='OriginalPrice']",
    "[class*='base-price']",
    "s[class*='price']",
    "del[class*='price']",
  ]);
  return raw ? normalizePrice(raw) : null;
}

export function extractDiscountPercent(): number | null {
  // Try explicit badge first
  const raw = queryText([
    "[data-testid='discount-badge']",
    "[class*='DiscountBadge']",
    "[class*='discountBadge']",
    "[class*='discount-badge']",
    "[class*='DiscountPercent']",
    "[class*='discountPercent']",
    "[class*='percent-off']",
  ]);
  if (raw) {
    const match = raw.match(/(\d+)/);
    if (match) return parseInt(match[1], 10);
  }
  return null;
}

export function extractCurrency(): string | null {
  // Try meta tag first (reliable)
  const meta = document.querySelector('meta[itemprop="priceCurrency"]');
  if (meta?.getAttribute("content")) return meta.getAttribute("content");

  // Try to derive from visible price symbol
  const priceEl = document.querySelector(
    "[data-testid='price-value'], [class*='PriceValue'], [class*='priceValue']"
  );
  const text = priceEl?.textContent?.trim() ?? "";
  if (text.startsWith("$")) return "USD";
  if (text.startsWith("€")) return "EUR";
  if (text.startsWith("£")) return "GBP";
  if (text.startsWith("¥")) return "JPY";
  if (text.includes("R$")) return "BRL";
  return null;
}

export function extractAvailability(): string | null {
  return queryText([
    "[data-testid='purchase-cta-label']",
    "[class*='PurchaseState']",
    "[class*='purchaseState']",
    "[class*='BuyButton']",
    "[class*='buyButton']",
    "button[class*='purchase']",
    "button[class*='Purchase']",
  ]);
}

/**
 * Main extraction entry point — defensive, returns null fields on failure.
 */
export function extractOffer(): ExtractedOffer {
  const slug = extractSlug();
  const title = extractTitle();
  const edition = extractEdition();
  const currentPrice = extractCurrentPrice();
  const basePrice = extractBasePrice();

  // Prefer explicit badge; fall back to computed
  const discountPercent =
    extractDiscountPercent() ?? inferDiscount(currentPrice, basePrice);

  const currency = extractCurrency();
  const availability = extractAvailability();

  return {
    title,
    edition,
    currentPrice,
    basePrice,
    discountPercent,
    currency,
    availability,
    slug,
  };
}
