import { isProductPage, observePage } from "./pageObserver";
import { extractOffer } from "./extractors";
import { appendObservation, loadGameHistory, loadThresholds, setWatched, setOwned } from "../storage/storage";
import { analyzeDeal } from "../scoring/analyzeDeal";
import { renderPanel, updatePanelState } from "../ui/panel";
import type { GameObservation } from "../shared/types";
import { PANEL_ID } from "../shared/constants";

let teardown: (() => void) | null = null;

async function runOnProductPage(): Promise<void> {
  if (!isProductPage()) {
    // Remove panel if navigated away from a product page
    document.getElementById(PANEL_ID)?.remove();
    return;
  }

  // Show loading state immediately
  renderPanel({ state: "loading" });

  try {
    const offer = extractOffer();

    if (!offer.title) {
      updatePanelState({ state: "error" });
      return;
    }

    const thresholds = await loadThresholds();

    // Build observation snapshot
    const obs: GameObservation = {
      gameKey: offer.slug,
      title: offer.title,
      edition: offer.edition,
      url: window.location.href,
      currentPrice: offer.currentPrice,
      basePrice: offer.basePrice,
      discountPercent: offer.discountPercent,
      currency: offer.currency,
      availability: offer.availability,
      observedAt: new Date().toISOString(),
    };

    // Persist and retrieve full history
    const history = await appendObservation(obs);
    const analysis = analyzeDeal(history.observations, offer, thresholds);

    // Wire up action handlers
    const onWatch = async () => {
      await setWatched(obs.gameKey, !history.watched);
      // Re-load to get latest state
      const updated = await loadGameHistory(obs.gameKey);
      renderPanel({
        state: "ready",
        analysis,
        history: updated ?? history,
        offer,
        onWatch,
        onOwned,
      });
    };

    const onOwned = async () => {
      await setOwned(obs.gameKey, !history.owned);
      const updated = await loadGameHistory(obs.gameKey);
      renderPanel({
        state: "ready",
        analysis,
        history: updated ?? history,
        offer,
        onWatch,
        onOwned,
      });
    };

    renderPanel({
      state: "ready",
      analysis,
      history,
      offer,
      onWatch,
      onOwned,
    });
  } catch (err) {
    console.error("[Epic Deal Brain] Error analysing page:", err);
    updatePanelState({ state: "error" });
  }
}

function init(): void {
  // Kick off immediately for current page
  runOnProductPage();

  // Watch for SPA navigation
  teardown = observePage(() => {
    runOnProductPage();
  });
}

init();
