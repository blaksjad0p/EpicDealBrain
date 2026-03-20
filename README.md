#  Epic Deal Brain

**A buyer-decision engine for the Epic Games Store.**

Epic Deal Brain is a Chrome extension that answers the one question a discount badge never does:

> *Should I buy this now, or wait?*

It analyzes the current offer against your locally stored price history and produces an explainable, scored recommendation — not a price badge, not a wishlist widget, not a shopping overlay. A decision.

---

## Why a decision engine, not a shopping overlay?

Most shopping extensions show you more information: more prices, more stores, more links. Epic Deal Brain shows you less, but better. Instead of dumping raw data, it synthesises what it knows into:

- A **Deal Brain Score** (0–100)
- A **recommendation label** ("Great buy now" → "Skip unless you want it now")
- A **confidence tier** (Low / Medium / High) — so you know when to trust the advice
- **2–4 plain-language reasons** that explain exactly why the score landed where it did

This is the difference between a dashboard and an analyst.

---

## Features

-  **Page detection** — Reliably identifies Epic Games Store product pages and survives client-side navigation (SPA routing)
-  **DOM extraction** — Pulls title, price, discount, currency, and availability from the page without any external API
-  **Scoring engine** — Deterministic, rule-based, fully explainable. No AI calls. No black boxes.
-  **Local price memory** — Stores per-game snapshots in `chrome.storage.local`. Gets smarter with each visit.
-  **Explainable reasons** — Every score comes with 2–4 concrete bullets mapped to real data points
-  **Watchlist** — Track games you care about; review them from the popup
-  **Owned flag** — Mark games you already own so they stop cluttering your decision space
-  **Configurable thresholds** — Adjust what "deep discount" means, penalty for frequent sales, lookback window, and panel position
-  **Fully local** — Zero network requests. No accounts. No analytics. No servers.

---

## Screenshots

> *Screenshots will be added after the first public build.*

| Panel — Great Deal | Panel — Wait | Popup — Watchlist |
|---|---|---|
| `[screenshot]` | `[screenshot]` | `[screenshot]` |

---

## Installation

### From source (development)

```bash
# 1. Clone the repo
git clone https://github.com/your-repo/epic-deal-brain.git
cd epic-deal-brain

# 2. Install dependencies
npm install

# 3. Build the extension
npm run build

# 4. Load in Chrome
#    Open chrome://extensions
#    Enable "Developer mode"
#    Click "Load unpacked" → select this folder
```

### Development (watch mode)

```bash
npm run dev
```

---

## Development Commands

| Command | Description |
|---|---|
| `npm run build` | Production build (minified) |
| `npm run dev` | Watch mode for development |
| `npm test` | Run unit tests (Jest) |
| `npm run lint` | Lint TypeScript source |

---

## Architecture Overview

```mermaid
graph TD
    A[Epic Store Product Page] -->|DOM| B[content/extractors.ts]
    B --> C[ExtractedOffer]
    C --> D[storage/storage.ts]
    D -->|GameHistory| E[scoring/analyzeDeal.ts]
    E --> F[DealAnalysis]
    F --> G[ui/panel.ts]
    G -->|Injected HTML| A

    H[popup/index.ts] -->|loadAllWatched| D
    I[options/index.ts] -->|saveThresholds| D
    D -->|loadThresholds| E

    subgraph Scoring Engine
        E --> J[scoring/confidence.ts]
        E --> K[scoring/reasons.ts]
    end
```

**Folder structure:**

```
src/
├── background/    # MV3 service worker (minimal)
├── content/       # Page detection, DOM extraction, entry point
│   ├── index.ts
│   ├── extractors.ts
│   └── pageObserver.ts
├── scoring/       # Pure business logic — no DOM, fully testable
│   ├── analyzeDeal.ts
│   ├── confidence.ts
│   └── reasons.ts
├── shared/        # Types and constants shared across modules
│   ├── types.ts
│   └── constants.ts
├── storage/       # chrome.storage.local abstraction
│   └── storage.ts
├── ui/            # Panel rendering (DOM only, no scoring)
│   ├── panel.ts
│   └── styles.css
├── popup/         # Extension popup (watchlist)
└── options/       # Settings page
tests/
└── analyzeDeal.test.ts
```

---

## How Epic Deal Brain Thinks

### Inputs used

| Input | Source |
|---|---|
| Current discount % | DOM extraction |
| Current price | DOM extraction |
| Base / original price | DOM extraction |
| Observed lowest price | Local storage history |
| Average historical discount | Local storage history |
| Sale frequency estimate | Inferred from snapshot timestamps |
| Days since last deep deal | Inferred from snapshot timestamps |
| Number of snapshots | Local storage history |

### What raises the score

- Higher discount depth (especially ≥ 40%, maximised at ≥ 60%)
- Current price at or below the locally observed low
- Rare or infrequent sales history (waiting carries real opportunity cost)
- Long gap since the last comparable deal appeared
- More snapshots = higher confidence modifier

### What lowers the score

- Current price well above the observed historical low
- Game goes on sale frequently (waiting is safe and likely)
- A similar or better deal appeared recently (< 30 days ago)
- Very few snapshots (penalises confidence, not score directly)
- No meaningful discount (full or near-full price)

### Why confidence matters

The score is only as good as the data behind it. With 0–2 snapshots the engine has almost no historical context, so confidence is **Low** and the score is deliberately conservative. With 3–7 snapshots confidence is **Medium**. With 8+ snapshots confidence is **High** and the recommendation is most reliable.

The confidence tier is shown visibly in the panel so you always know how much to trust the output.

---

## Scoring Model

| Component | Range |
|---|---|
| Discount depth | 0 → +35 |
| Price vs observed low | −20 → +25 |
| Sale rarity / frequency | −20 → +20 |
| Recency of best deal | −15 → +10 |
| Confidence modifier | −10 → +10 |
| **Total** | **0–100 (clamped)** |

| Score | Label |
|---|---|
| 85–100 | Great buy now |
| 70–84 | Good deal |
| 50–69 | Decent — wait is reasonable |
| 30–49 | Wait for a better sale |
| 0–29 | Skip unless you want it now |

---

## Privacy

**All data is stored exclusively in your browser using `chrome.storage.local`.**

- No servers, no accounts, no sign-in
- No analytics or telemetry of any kind
- No requests to third-party domains
- No affiliate links
- The extension only activates on `store.epicgames.com`

If optional cloud sync is ever added in a future version, it will be strictly opt-in and clearly documented.

---

## Known Limitations

- **Epic DOM structure can change.** Selectors are written with multiple fallbacks, but a major site redesign may require a selector update.
- **History only builds over time.** On first visit, the engine has no local data and confidence is Low by design.
- **Price extraction is display-based.** The extension reads what Epic shows in the UI — it cannot access backend pricing APIs.
- **One-edition scope.** Each edition (Standard, Deluxe, etc.) is tracked as a separate game key based on the URL slug.
- **No cross-store comparison.** Epic Deal Brain focuses exclusively on Epic's own pricing history, not external storefronts.

---

## Roadmap

- [ ] **Optional cloud sync** — Opt-in backup and restore of local price history via a user-provided sync target
- [ ] **Better sale event detection** — Smarter clustering of sale snapshots to identify seasonal events (Summer Sale, Mega Sale, etc.)
- [ ] **Import / export** — Export your local history as JSON; import from another device
- [ ] **Optional notifications** — Notify when a watched game hits a user-defined score threshold
- [ ] **Optional external enrichment** — Opt-in integration with public price APIs (ITAD, etc.) to supplement local data
- [ ] **Buying profiles** — User-defined presets: "Aggressive saver (buy at 60%+)", "Patient collector (buy at all-time low only)", etc.
- [ ] **Firefox support** — Port to Manifest V2/V3 for Firefox via WebExtensions API

---

## Contributing

Pull requests are welcome. Please open an issue first to discuss significant changes.

```bash
npm test    # all tests must pass
npm run lint  # no lint errors
```

---

## License

MIT — see [LICENSE](LICENSE).
