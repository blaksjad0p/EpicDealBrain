import type { GameHistory, GameObservation, UserThresholds } from "../shared/types";
import {
  STORAGE_KEY_PREFIX,
  STORAGE_THRESHOLDS_KEY,
  MAX_OBSERVATIONS_PER_GAME,
  DISCOUNT,
  SALE_FREQUENCY,
  RECENCY_WINDOW_DAYS,
} from "../shared/constants";

// Default user-adjustable thresholds
const DEFAULT_THRESHOLDS: UserThresholds = {
  deepDiscountMin: DISCOUNT.DEEP_MIN,
  historicDiscountMin: DISCOUNT.HISTORIC_MIN,
  frequentSalePenaltyThreshold: SALE_FREQUENCY.FREQUENT_THRESHOLD,
  recentSaleWindowDays: RECENCY_WINDOW_DAYS,
  panelPosition: "inline",
};

function gameStorageKey(gameKey: string): string {
  return `${STORAGE_KEY_PREFIX}${gameKey}`;
}

export async function loadGameHistory(gameKey: string): Promise<GameHistory | null> {
  const key = gameStorageKey(gameKey);
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (result) => {
      resolve((result[key] as GameHistory) ?? null);
    });
  });
}

export async function saveGameHistory(history: GameHistory): Promise<void> {
  const key = gameStorageKey(history.gameKey);
  // Cap stored observations to avoid unbounded growth
  if (history.observations.length > MAX_OBSERVATIONS_PER_GAME) {
    history.observations = history.observations.slice(-MAX_OBSERVATIONS_PER_GAME);
  }
  return new Promise((resolve) => {
    chrome.storage.local.set({ [key]: history }, resolve);
  });
}

export async function appendObservation(obs: GameObservation): Promise<GameHistory> {
  const existing = await loadGameHistory(obs.gameKey);
  const history: GameHistory = existing ?? {
    gameKey: obs.gameKey,
    title: obs.title,
    observations: [],
    watched: false,
    owned: false,
  };

  // Always update title to latest
  history.title = obs.title;

  // Avoid duplicate snapshots within the same hour
  const lastObs = history.observations[history.observations.length - 1];
  const hourAgo = Date.now() - 60 * 60 * 1000;
  const lastTime = lastObs ? new Date(lastObs.observedAt).getTime() : 0;
  if (lastTime < hourAgo) {
    history.observations.push(obs);
  }

  await saveGameHistory(history);
  return history;
}

export async function setWatched(gameKey: string, watched: boolean): Promise<void> {
  const history = await loadGameHistory(gameKey);
  if (!history) return;
  history.watched = watched;
  await saveGameHistory(history);
}

export async function setOwned(gameKey: string, owned: boolean): Promise<void> {
  const history = await loadGameHistory(gameKey);
  if (!history) return;
  history.owned = owned;
  await saveGameHistory(history);
}

export async function loadAllWatched(): Promise<GameHistory[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (items) => {
      const results: GameHistory[] = [];
      for (const [key, value] of Object.entries(items)) {
        if (key.startsWith(STORAGE_KEY_PREFIX)) {
          const h = value as GameHistory;
          if (h.watched) results.push(h);
        }
      }
      resolve(results);
    });
  });
}

export async function loadAllGames(): Promise<GameHistory[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (items) => {
      const results: GameHistory[] = [];
      for (const [key, value] of Object.entries(items)) {
        if (key.startsWith(STORAGE_KEY_PREFIX)) {
          results.push(value as GameHistory);
        }
      }
      resolve(results);
    });
  });
}

export async function removeGame(gameKey: string): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.remove(gameStorageKey(gameKey), resolve);
  });
}

export async function loadThresholds(): Promise<UserThresholds> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_THRESHOLDS_KEY, (result) => {
      const stored = result[STORAGE_THRESHOLDS_KEY] as Partial<UserThresholds> | undefined;
      resolve({ ...DEFAULT_THRESHOLDS, ...stored });
    });
  });
}

export async function saveThresholds(thresholds: UserThresholds): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_THRESHOLDS_KEY]: thresholds }, resolve);
  });
}
