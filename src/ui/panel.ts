import type { DealAnalysis, ExtractedOffer, GameHistory } from "../shared/types";
import { PANEL_ID } from "../shared/constants";

// Inline styles are injected via the companion styles.css file loaded by the content script.
// This module manages DOM creation and updates only.

type PanelState =
  | { state: "loading" }
  | { state: "error" }
  | {
      state: "ready";
      analysis: DealAnalysis;
      history: GameHistory;
      offer: ExtractedOffer;
      onWatch: () => void;
      onOwned: () => void;
    };

function scoreColor(score: number): string {
  if (score >= 85) return "#22c55e"; // green
  if (score >= 70) return "#84cc16"; // lime
  if (score >= 50) return "#eab308"; // yellow
  if (score >= 30) return "#f97316"; // orange
  return "#ef4444";                  // red
}

function confidenceBadge(confidence: "low" | "medium" | "high"): string {
  const colors: Record<string, string> = {
    low: "#94a3b8",
    medium: "#60a5fa",
    high: "#34d399",
  };
  return `<span class="edb-badge" style="background:${colors[confidence]}" title="Confidence: ${confidence}">${confidence.toUpperCase()}</span>`;
}

function formatPrice(price: number | null, currency: string | null): string {
  if (price === null) return "—";
  const sym = currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
  return `${sym}${price.toFixed(2)}`;
}

function renderLoading(): string {
  return `
    <div class="edb-panel" id="${PANEL_ID}" role="complementary" aria-label="Epic Deal Brain">
      <div class="edb-header">
        <span class="edb-logo">🧠 Epic Deal Brain</span>
      </div>
      <div class="edb-loading">Analysing deal…</div>
    </div>`;
}

function renderError(): string {
  return `
    <div class="edb-panel" id="${PANEL_ID}" role="complementary" aria-label="Epic Deal Brain">
      <div class="edb-header">
        <span class="edb-logo">🧠 Epic Deal Brain</span>
      </div>
      <div class="edb-error">Couldn't read this offer cleanly. Refresh or revisit later.</div>
    </div>`;
}

function renderReady(
  analysis: DealAnalysis,
  history: GameHistory,
  offer: ExtractedOffer,
  onWatch: () => void,
  onOwned: () => void
): string {
  const { score, label, confidence, summary, reasons, stats } = analysis;
  const color = scoreColor(score);
  const watchLabel = history.watched ? "Unwatch" : "Watch";
  const ownedLabel = history.owned ? "Unmark Owned" : "Mark Owned";
  const watchedClass = history.watched ? "edb-btn edb-btn--active" : "edb-btn";
  const ownedClass = history.owned ? "edb-btn edb-btn--active" : "edb-btn";

  const reasonsHtml = reasons
    .map((r) => `<li class="edb-reason">${r}</li>`)
    .join("");

  const statsHtml = [
    stats.snapshotCount > 0 ? `${stats.snapshotCount} snapshot${stats.snapshotCount === 1 ? "" : "s"}` : null,
    stats.observedLowestPrice !== null
      ? `Low: ${formatPrice(stats.observedLowestPrice, offer.currency)}`
      : null,
    stats.observedAverageDiscount !== null
      ? `Avg disc: ${stats.observedAverageDiscount.toFixed(0)}%`
      : null,
    stats.daysSinceBestObservedDeal !== null
      ? `Best deal: ${Math.round(stats.daysSinceBestObservedDeal)}d ago`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const ownedBanner = history.owned
    ? `<div class="edb-owned-banner">✅ You've marked this as owned</div>`
    : "";

  return `
    <div class="edb-panel" id="${PANEL_ID}" role="complementary" aria-label="Epic Deal Brain">
      <div class="edb-header">
        <span class="edb-logo">🧠 Epic Deal Brain</span>
        <button class="edb-close" aria-label="Close panel" title="Close">✕</button>
      </div>

      ${ownedBanner}

      <div class="edb-score-row">
        <span class="edb-score" style="color:${color}" title="Deal Brain Score">${score}</span>
        <span class="edb-label" style="color:${color}">${label}</span>
        ${confidenceBadge(confidence)}
      </div>

      <p class="edb-summary">${summary}</p>

      <ul class="edb-reasons" aria-label="Reasons">
        ${reasonsHtml}
      </ul>

      ${statsHtml ? `<div class="edb-stats">${statsHtml}</div>` : ""}

      <div class="edb-actions">
        <button class="edb-btn ${watchedClass}" data-action="watch" aria-pressed="${history.watched}" title="${watchLabel} this game">
          ${history.watched ? "★ Watching" : "☆ Watch"}
        </button>
        <button class="edb-btn ${ownedClass}" data-action="owned" aria-pressed="${history.owned}" title="${ownedLabel}">
          ${history.owned ? "✅ Owned" : "🎮 Mark Owned"}
        </button>
      </div>
    </div>`;
}

function getOrCreateContainer(): HTMLElement {
  let container = document.getElementById("edb-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "edb-container";

    // Inject styles
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = chrome.runtime.getURL("src/ui/styles.css");
    document.head.appendChild(link);

    // Try to inject near the purchase section, fall back to fixed overlay
    const purchaseSection =
      document.querySelector("[data-testid='purchase-section']") ??
      document.querySelector("[class*='PurchaseSection']") ??
      document.querySelector("[class*='buySection']") ??
      document.querySelector("[class*='OfferDetail']");

    if (purchaseSection) {
      purchaseSection.insertAdjacentElement("afterend", container);
    } else {
      container.classList.add("edb-floating");
      document.body.appendChild(container);
    }
  }
  return container;
}

function attachPanelListeners(onWatch: () => void, onOwned: () => void): void {
  const panel = document.getElementById(PANEL_ID);
  if (!panel) return;

  panel.querySelector("[data-action='watch']")?.addEventListener("click", onWatch);
  panel.querySelector("[data-action='owned']")?.addEventListener("click", onOwned);
  panel.querySelector(".edb-close")?.addEventListener("click", () => {
    document.getElementById("edb-container")?.remove();
  });
}

export function renderPanel(state: PanelState): void {
  const container = getOrCreateContainer();

  if (state.state === "loading") {
    container.innerHTML = renderLoading();
    return;
  }

  if (state.state === "error") {
    container.innerHTML = renderError();
    return;
  }

  const { analysis, history, offer, onWatch, onOwned } = state;
  container.innerHTML = renderReady(analysis, history, offer, onWatch, onOwned);
  attachPanelListeners(onWatch, onOwned);
}

export function updatePanelState(state: Extract<PanelState, { state: "loading" | "error" }>): void {
  renderPanel(state);
}
