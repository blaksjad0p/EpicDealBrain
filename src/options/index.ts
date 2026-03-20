import { loadThresholds, saveThresholds } from "../storage/storage";
import type { UserThresholds } from "../shared/types";

const DEFAULTS: UserThresholds = {
  deepDiscountMin: 40,
  historicDiscountMin: 60,
  frequentSalePenaltyThreshold: 0.8,
  recentSaleWindowDays: 90,
  panelPosition: "inline",
};

function populateForm(thresholds: UserThresholds): void {
  (document.getElementById("deepDiscountMin") as HTMLInputElement).value =
    String(thresholds.deepDiscountMin);
  (document.getElementById("historicDiscountMin") as HTMLInputElement).value =
    String(thresholds.historicDiscountMin);
  (document.getElementById("frequentSalePenaltyThreshold") as HTMLInputElement).value =
    String(thresholds.frequentSalePenaltyThreshold);
  (document.getElementById("recentSaleWindowDays") as HTMLInputElement).value =
    String(thresholds.recentSaleWindowDays);
  (document.getElementById("panelPosition") as HTMLSelectElement).value =
    thresholds.panelPosition;
}

function readForm(): UserThresholds {
  return {
    deepDiscountMin: parseFloat(
      (document.getElementById("deepDiscountMin") as HTMLInputElement).value
    ),
    historicDiscountMin: parseFloat(
      (document.getElementById("historicDiscountMin") as HTMLInputElement).value
    ),
    frequentSalePenaltyThreshold: parseFloat(
      (document.getElementById("frequentSalePenaltyThreshold") as HTMLInputElement).value
    ),
    recentSaleWindowDays: parseInt(
      (document.getElementById("recentSaleWindowDays") as HTMLInputElement).value,
      10
    ),
    panelPosition: (document.getElementById("panelPosition") as HTMLSelectElement)
      .value as "inline" | "floating",
  };
}

function showSaved(): void {
  const msg = document.getElementById("status-msg")!;
  msg.style.display = "inline";
  setTimeout(() => {
    msg.style.display = "none";
  }, 2000);
}

async function init(): Promise<void> {
  const thresholds = await loadThresholds();
  populateForm(thresholds);

  document.getElementById("settings-form")!.addEventListener("submit", async (e) => {
    e.preventDefault();
    const updated = readForm();
    await saveThresholds(updated);
    showSaved();
  });

  document.getElementById("btn-reset")!.addEventListener("click", async () => {
    populateForm(DEFAULTS);
    await saveThresholds(DEFAULTS);
    showSaved();
  });
}

document.addEventListener("DOMContentLoaded", init);
