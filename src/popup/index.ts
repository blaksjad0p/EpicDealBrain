import { loadAllWatched, removeGame, setWatched } from "../storage/storage";
import type { GameHistory } from "../shared/types";

function scoreColor(score: number): string {
  if (score >= 85) return "#22c55e";
  if (score >= 70) return "#84cc16";
  if (score >= 50) return "#eab308";
  if (score >= 30) return "#f97316";
  return "#ef4444";
}

function formatPrice(price: number | null, currency: string | null): string {
  if (price === null) return "—";
  const sym = currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
  return `${sym}${price.toFixed(2)}`;
}

function getLastScore(history: GameHistory): number | null {
  // We don't persist analysis — derive a rough signal from last observation discount
  const last = history.observations[history.observations.length - 1];
  if (!last || last.discountPercent === null) return null;
  // Map discount to rough score proxy for display only
  return Math.min(100, Math.round(last.discountPercent * 1.5));
}

function getLastPrice(history: GameHistory): { price: number | null; currency: string | null } {
  const last = history.observations[history.observations.length - 1];
  return { price: last?.currentPrice ?? null, currency: last?.currency ?? null };
}

function renderGameRow(history: GameHistory, container: HTMLElement): void {
  const score = getLastScore(history);
  const { price, currency } = getLastPrice(history);
  const last = history.observations[history.observations.length - 1];
  const discount = last?.discountPercent;

  const row = document.createElement("div");
  row.className = "game-row";
  row.setAttribute("data-key", history.gameKey);

  const ownedTag = history.owned
    ? `<span class="owned-tag" title="You own this game">OWNED</span>`
    : "";

  const metaParts = [
    price !== null ? formatPrice(price, currency) : null,
    discount !== null && discount > 0 ? `−${discount}%` : null,
    last?.observedAt ? new Date(last.observedAt).toLocaleDateString() : null,
  ].filter(Boolean);

  row.innerHTML = `
    <div class="game-info">
      <div class="game-title" title="${history.title}">${history.title}${ownedTag}</div>
      <div class="game-meta">${metaParts.join(" · ")}</div>
    </div>
    ${score !== null ? `<div class="game-score" style="color:${scoreColor(score)}" title="Estimated deal score">${score}</div>` : ""}
    <button class="btn-remove" title="Remove from watchlist" aria-label="Remove ${history.title} from watchlist">✕</button>
  `;

  row.querySelector(".btn-remove")?.addEventListener("click", async () => {
    await setWatched(history.gameKey, false);
    row.remove();

    // Show empty state if no more rows
    const remaining = container.querySelectorAll(".game-row");
    if (remaining.length === 0) {
      document.getElementById("empty-msg")!.style.display = "block";
    }
  });

  container.appendChild(row);
}

async function init(): Promise<void> {
  const watchList = document.getElementById("watch-list")!;
  const emptyMsg = document.getElementById("empty-msg")!;
  const optionsLink = document.getElementById("options-link")!;

  optionsLink.addEventListener("click", (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  const games = await loadAllWatched();

  if (games.length === 0) {
    emptyMsg.style.display = "block";
    return;
  }

  emptyMsg.style.display = "none";

  // Sort: owned last, then by last observation date descending
  const sorted = [...games].sort((a, b) => {
    if (a.owned !== b.owned) return a.owned ? 1 : -1;
    const aTime = a.observations[a.observations.length - 1]?.observedAt ?? "";
    const bTime = b.observations[b.observations.length - 1]?.observedAt ?? "";
    return bTime.localeCompare(aTime);
  });

  for (const game of sorted) {
    renderGameRow(game, watchList);
  }
}

document.addEventListener("DOMContentLoaded", init);
