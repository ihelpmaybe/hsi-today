import "./style.css";
import {
  type BakeChainId,
  type HsiRow,
  type LiquidationRow,
  HEDRON,
  HSIM,
  bidMintReturn,
  esc,
  estimateMintableForward,
  fmtHdrn,
  fmtHex,
  fmtShares,
  hdrnPerHex,
  loadHdrnDay,
  loadHexGlobals,
  loadHsIs,
  loadLiquidationsByIds,
  parseAddresses,
  scanLiquidations,
  scanRecentLiquidations,
  shortAddr,
} from "bake-family-kit";
import { auctionCard, fmtCountdown, hsiCard } from "./cards";

function return365(r: LiquidationRow): number {
  const s = r.stake;
  if (s?.mintableHdrn == null || s.stakeShares == null || s.launchBonus == null) return 0;
  const m365 = estimateMintableForward(s.mintableHdrn, s.stakeShares, s.launchBonus, 365);
  return bidMintReturn(r.bidAmount, m365);
}

const LS = "hsi-today:v2";

type Saved = {
  addrs: string;
  chain: string;
  watch: string[];
  watchedAuctions: number[];
  activeOnly: boolean;
  tab: "watching" | "auctions" | "hsis";
  auctionSort: "live" | "bid" | "id" | "return" | "return365";
  hideLoaned: boolean;
  canBidOnly: boolean;
  hideLoanedAuctions: boolean;
  auctionQuery: string;
  hsiKind: "all" | "instance" | "token";
  recentWindow: number;
};

function loadSaved(): Saved {
  const base: Saved = {
    addrs: "",
    chain: "369",
    watch: [],
    watchedAuctions: [],
    activeOnly: true,
    tab: "auctions",
    auctionSort: "live",
    hideLoaned: false,
    canBidOnly: false,
    hideLoanedAuctions: false,
    auctionQuery: "",
    hsiKind: "all",
    recentWindow: 120,
  };
  try {
    const raw = localStorage.getItem(LS);
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Saved>) };
  } catch {
    /* ignore */
  }
  return base;
}

function saveSaved(s: Saved) {
  localStorage.setItem(LS, JSON.stringify(s));
}

const saved = loadSaved();
const root = document.querySelector<HTMLDivElement>("#app")!;

root.innerHTML = `
  <div class="app">
    <a class="skip" href="#board">Skip to board</a>
    <header class="topnav">
      <div class="topnav-inner">
        <a class="brand" href="#">HSI <span>Today</span></a>
        <nav class="navlinks" aria-label="Primary">
          <a href="../bake-hex-today/">Bake HEX Today</a>
          <a href="https://hedron.pro" target="_blank" rel="noopener">Hedron</a>
          <a href="https://app.icosa.pro" target="_blank" rel="noopener">Icosa</a>
          <a id="hedronContract" href="https://scan.pulsechain.com/address/${HEDRON}" target="_blank" rel="noopener">Hedron</a>
          <a id="hsimContract" href="https://scan.pulsechain.com/address/${HSIM}" target="_blank" rel="noopener">HSIM</a>
        </nav>
      </div>
    </header>

    <main class="shell" id="view">
      <h1 style="margin:0 0 0.35rem;font-size:clamp(1.45rem,2.5vw,1.75rem);letter-spacing:-0.02em">HSI Today</h1>
      <p class="lede">Read-only HSIs and Hedron liquidation auctions. Live = wall-clock bid window (on-chain active never clears). Quiet markets may show only ended auctions near high-water. No wallet connect, no bids. HDRN / ICOSA / WAATSA charts stay on <a class="lede-link" href="https://hedron.today" target="_blank" rel="noopener">hedron.today</a> — this face is the auction / HSI bag board.</p>

      <div class="tabs" role="tablist" aria-label="Boards">
        <button class="tab" role="tab" type="button" data-tab="watching" aria-selected="${saved.tab === "watching"}">Watching <kbd>1</kbd></button>
        <button class="tab" role="tab" type="button" data-tab="auctions" aria-selected="${saved.tab === "auctions"}">Auctions <kbd>2</kbd></button>
        <button class="tab" role="tab" type="button" data-tab="hsis" aria-selected="${saved.tab === "hsis"}">HSIs <kbd>3</kbd></button>
      </div>

      <div class="layout">
        <aside class="panel">
          <h2>Owner / chain</h2>
          <div class="field">
            <label for="addrs">Address(es) · Ctrl+Enter</label>
            <textarea id="addrs" spellcheck="false" placeholder="0x… comma-separated OK">${esc(saved.addrs)}</textarea>
          </div>
          <div class="field">
            <label for="chain">Chain</label>
            <select id="chain">
              <option value="369" ${saved.chain === "369" ? "selected" : ""}>PulseChain</option>
              <option value="1" ${saved.chain === "1" ? "selected" : ""}>Ethereum</option>
            </select>
          </div>
          <button class="primary" type="button" id="load">Load HSIs</button>
          <button class="ghost" type="button" id="watchAdd" style="margin-top:0.5rem">Add to watching</button>
          <div id="watchList" class="watch-list"></div>

          <h2 style="margin-top:1.25rem">Auction scan</h2>
          <button class="primary" type="button" id="scanRecent">Scan recent live window <kbd>S</kbd></button>
          <div class="price-presets" style="margin-top:0.45rem" aria-label="Recent window size">
            <button type="button" class="ghost win-preset" data-win="40">Last 40</button>
            <button type="button" class="ghost win-preset" data-win="120">Last 120</button>
            <button type="button" class="ghost win-preset" data-win="250">Last 250</button>
            <button type="button" class="ghost win-preset" data-win="500">Last 500</button>
          </div>
          <div class="row2" style="margin-top:0.65rem">
            <div class="field"><label for="fromId">From id</label><input id="fromId" type="number" min="1" value="1" /></div>
            <div class="field"><label for="toId">To id</label><input id="toId" type="number" min="1" value="250" /></div>
          </div>
          <label class="check"><input id="activeOnly" type="checkbox" ${saved.activeOnly ? "checked" : ""} /> Live bid window only</label>
          <label class="check"><input id="enrich" type="checkbox" checked /> Enrich stake data</label>
          <button class="ghost" type="button" id="scan" style="margin-top:0.5rem">Scan window</button>
          <button class="ghost" type="button" id="clearBoard" style="margin-top:0.5rem">Clear board</button>
          <p class="tiny-hint">Tip: Scan recent first. Custom From/To for older ids. Ctrl+Enter loads HSIs.</p>
        </aside>

        <section>
          <p id="status" class="status" role="status" aria-live="polite">Pick a board. Load an owner or scan auctions.</p>
          <div id="summary" class="stats" hidden></div>
          <div id="board"></div>
        </section>
      </div>

      <nav class="foot" aria-label="HSI Today links">
        Unofficial read-only tool. Distinct from HSI Watch. / focuses address · Ctrl+Enter loads. No bids / loans / wallet connect. Not financial advice.
        <div style="margin-top:0.35rem"><a href="../bake-hex-today/">Bake HEX Today</a></div>
      </nav>
    </main>
  </div>
`;

const addrsEl = root.querySelector<HTMLTextAreaElement>("#addrs")!;
const chainEl = root.querySelector<HTMLSelectElement>("#chain")!;
const loadBtn = root.querySelector<HTMLButtonElement>("#load")!;
const watchAddBtn = root.querySelector<HTMLButtonElement>("#watchAdd")!;
const watchListEl = root.querySelector<HTMLDivElement>("#watchList")!;
const statusEl = root.querySelector<HTMLParagraphElement>("#status")!;
const summaryEl = root.querySelector<HTMLDivElement>("#summary")!;
const boardEl = root.querySelector<HTMLDivElement>("#board")!;
const fromEl = root.querySelector<HTMLInputElement>("#fromId")!;
const toEl = root.querySelector<HTMLInputElement>("#toId")!;
const activeOnlyEl = root.querySelector<HTMLInputElement>("#activeOnly")!;
const enrichEl = root.querySelector<HTMLInputElement>("#enrich")!;
const scanBtn = root.querySelector<HTMLButtonElement>("#scan")!;
const scanRecentBtn = root.querySelector<HTMLButtonElement>("#scanRecent")!;
const clearBoardBtn = root.querySelector<HTMLButtonElement>("#clearBoard")!;
const tabs = [...root.querySelectorAll<HTMLButtonElement>(".tab")];

addrsEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    void loadHsis();
  }
});
window.addEventListener("keydown", (e) => {
  const t = e.target as HTMLElement | null;
  const typing =
    t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
  if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === "1") {
      e.preventDefault();
      setTab("watching");
      return;
    }
    if (e.key === "2") {
      e.preventDefault();
      setTab("auctions");
      return;
    }
    if (e.key === "3") {
      e.preventDefault();
      setTab("hsis");
      return;
    }
    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      scanRecentBtn.click();
      return;
    }
  }
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  if (typing) return;
  e.preventDefault();
  addrsEl.focus();
});

let hexDay = 0;
let hsiRows: HsiRow[] = [];
let auctionRows: LiquidationRow[] = [];

function chainId(): BakeChainId {
  return Number(chainEl.value) === 1 ? 1 : 369;
}

function persist() {
  saved.addrs = addrsEl.value;
  saved.chain = chainEl.value;
  saved.activeOnly = activeOnlyEl.checked;
  saveSaved(saved);
}

function setTab(name: Saved["tab"]) {
  saved.tab = name;
  persist();
  tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
  paintBoard();
}

function renderWatch() {
  if (!saved.watch.length) {
    watchListEl.innerHTML = `<span class="empty">No watched addresses.</span>`;
    return;
  }
  watchListEl.innerHTML = saved.watch
    .map(
      (a) =>
        `<span class="watch-chip-wrap"><button type="button" class="watch-chip" data-addr="${esc(a)}">${esc(shortAddr(a))}</button><button type="button" class="watch-x" data-addr="${esc(a)}" aria-label="Remove">×</button></span>`,
    )
    .join("");
  watchListEl.querySelectorAll<HTMLButtonElement>(".watch-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      addrsEl.value = btn.dataset.addr || "";
      void loadHsis();
    });
  });
  watchListEl.querySelectorAll<HTMLButtonElement>(".watch-x").forEach((btn) => {
    btn.addEventListener("click", () => {
      const addr = (btn.dataset.addr || "").toLowerCase();
      saved.watch = saved.watch.filter((x) => x.toLowerCase() !== addr);
      persist();
      renderWatch();
      if (saved.tab === "watching") paintBoard();
    });
  });
}

function explorerAddr(addr: string): string {
  return chainId() === 1
    ? `https://etherscan.io/address/${addr}`
    : `https://scan.pulsechain.com/address/${addr}`;
}

let topBidId: number | null = null;

function renderAuctionCard(r: LiquidationRow): string {
  return auctionCard(r, {
    watched: saved.watchedAuctions.includes(r.id),
    isTop: topBidId != null && r.id === topBidId,
    explorerAddr,
  });
}

function paintWatching(watchedAuctions: LiquidationRow[]) {
  const addrs = saved.watch;
  boardEl.innerHTML = `
    <h2 class="section-title">Watching</h2>
    <p class="lede">Addresses and auctions you pinned on this machine.</p>
    <h3 class="section-title">Addresses</h3>
    <div class="grid">${
      addrs.length
        ? addrs
            .map(
              (a) =>
                `<article class="card"><h3>${esc(shortAddr(a))}</h3><p class="empty">${esc(a)}</p><button class="ghost load-watch" data-addr="${esc(a)}">Load HSIs</button></article>`,
            )
            .join("")
        : `<p class="empty">No watched addresses yet.</p>`
    }</div>
    <h3 class="section-title">Auctions ${
      saved.watchedAuctions.length
        ? `<button type="button" class="ghost" id="unwatchAll" style="width:auto;margin-left:0.5rem;padding:0.2rem 0.5rem;font-size:0.75rem">Clear pins</button>`
        : ""
    }</h3>
    <div class="grid">${
      watchedAuctions.length
        ? watchedAuctions.map(renderAuctionCard).join("")
        : `<p class="empty">${saved.watchedAuctions.length ? "Could not resolve watched auction ids." : "Watch auctions from the Auctions board after a scan."}</p>`
    }</div>
  `;
  boardEl.querySelector<HTMLButtonElement>("#unwatchAll")?.addEventListener("click", () => {
    saved.watchedAuctions = [];
    persist();
    paintBoard();
  });
  boardEl.querySelectorAll<HTMLButtonElement>(".load-watch").forEach((b) => {
    b.addEventListener("click", () => {
      addrsEl.value = b.dataset.addr || "";
      setTab("hsis");
      void loadHsis();
    });
  });
  bindWatchAuctionButtons();
}

async function refreshWatchingAuctions() {
  if (!saved.watchedAuctions.length) {
    paintWatching([]);
    return;
  }
  const cached = auctionRows.filter((r) => saved.watchedAuctions.includes(r.id));
  const missing = saved.watchedAuctions.filter((id) => !cached.some((r) => r.id === id));
  if (!missing.length) {
    paintWatching(cached);
    return;
  }
  statusEl.classList.remove("err");
  statusEl.textContent = "Refreshing watched auctions…";
  try {
    const day = await ensureHexDay();
    const fetched = await loadLiquidationsByIds(chainId(), missing, {
      enrich: enrichEl.checked,
      hexDay: day,
    });
    const byId = new Map<number, LiquidationRow>();
    for (const r of [...cached, ...fetched]) byId.set(r.id, r);
    const ordered = saved.watchedAuctions
      .map((id) => byId.get(id))
      .filter((r): r is LiquidationRow => !!r);
    paintWatching(ordered);
    statusEl.textContent = `${ordered.length}/${saved.watchedAuctions.length} watched auctions loaded.`;
  } catch (e) {
    paintWatching(cached);
    statusEl.classList.add("err");
    statusEl.textContent = e instanceof Error ? e.message : String(e);
  }
}

function paintBoard() {
  if (saved.tab === "watching") {
    const cached = auctionRows.filter((r) => saved.watchedAuctions.includes(r.id));
    paintWatching(cached);
    if (saved.watchedAuctions.some((id) => !cached.some((r) => r.id === id))) {
      void refreshWatchingAuctions();
    }
    return;
  }

  if (saved.tab === "hsis") {
    let rows = saved.hideLoaned ? hsiRows.filter((r) => !r.isLoaned) : hsiRows;
    if (saved.hsiKind !== "all") rows = rows.filter((r) => r.kind === saved.hsiKind);
    const bagShares = hsiRows.reduce((a, x) => a + (x.stakeShares ?? 0n), 0n);
    boardEl.innerHTML = `
      <h2 class="section-title">HSIs</h2>
      ${
        hsiRows.length
          ? `<div class="filter-strip">
              <label class="chip sort-chip"><input id="hideLoaned" type="checkbox" ${saved.hideLoaned ? "checked" : ""} /> Hide loaned</label>
              <label class="chip sort-chip">Kind
                <select id="hsiKind">
                  <option value="all" ${saved.hsiKind === "all" ? "selected" : ""}>All</option>
                  <option value="instance" ${saved.hsiKind === "instance" ? "selected" : ""}>Instance</option>
                  <option value="token" ${saved.hsiKind === "token" ? "selected" : ""}>Token</option>
                </select>
              </label>
              <span class="chip">${esc(rows.length)} shown</span>
            </div>`
          : ""
      }
      <div class="grid">${
        rows.length
          ? rows.map((r) => hsiCard(r, bagShares, explorerAddr)).join("")
          : `<div class="empty">${
              hsiRows.length
                ? "No HSIs match filters."
                : 'Load an owner address.<br/><button type="button" class="primary" id="focusAddr" style="width:auto;margin-top:0.75rem">Focus address</button>'
            }</div>`
      }</div>
    `;
    boardEl.querySelector<HTMLButtonElement>("#focusAddr")?.addEventListener("click", () => {
      addrsEl.focus();
    });
    boardEl.querySelector<HTMLInputElement>("#hideLoaned")?.addEventListener("change", (e) => {
      saved.hideLoaned = (e.target as HTMLInputElement).checked;
      persist();
      paintBoard();
    });
    boardEl.querySelector<HTMLSelectElement>("#hsiKind")?.addEventListener("change", (e) => {
      const v = (e.target as HTMLSelectElement).value;
      saved.hsiKind = v === "instance" || v === "token" ? v : "all";
      persist();
      paintBoard();
    });
    bindCopyButtons();
    return;
  }

  let pool = saved.canBidOnly ? auctionRows.filter((r) => r.canBid) : [...auctionRows];
  if (saved.hideLoanedAuctions) {
    pool = pool.filter((r) => !r.stake?.isLoaned);
  }
  if (saved.auctionQuery.trim()) {
    const q = saved.auctionQuery.trim().toLowerCase();
    pool = pool.filter(
      (r) =>
        String(r.id).includes(q) ||
        r.hsiAddress.toLowerCase().includes(q) ||
        r.liquidator.toLowerCase().includes(q) ||
        shortAddr(r.hsiAddress).toLowerCase().includes(q),
    );
  }
  const sorted = [...pool].sort((a, b) => {
    if (saved.auctionSort === "bid") {
      if (b.bidAmount === a.bidAmount) return b.id - a.id;
      return b.bidAmount > a.bidAmount ? 1 : -1;
    }
    if (saved.auctionSort === "id") return b.id - a.id;
    if (saved.auctionSort === "return") {
      const ra = bidMintReturn(a.bidAmount, a.stake?.mintableHdrn ?? 0);
      const rb = bidMintReturn(b.bidAmount, b.stake?.mintableHdrn ?? 0);
      return rb - ra || b.id - a.id;
    }
    if (saved.auctionSort === "return365") {
      return return365(b) - return365(a) || b.id - a.id;
    }
    return (
      Number(b.isLive) - Number(a.isLive) ||
      Number(b.canBid) - Number(a.canBid) ||
      b.id - a.id
    );
  });
  const liveN = auctionRows.filter((r) => r.isLive).length;
  const bidN = auctionRows.filter((r) => r.canBid).length;
  const endedN = auctionRows.length - liveN;
  const bidSum = sorted.reduce((a, r) => a + r.bidAmount, 0n);
  const topBid = sorted.reduce(
    (best, r) => (best == null || r.bidAmount > best.bidAmount ? r : best),
    null as LiquidationRow | null,
  );
  topBidId = topBid?.id ?? null;
  boardEl.innerHTML = `
    <h2 class="section-title">Auctions &amp; liquidations</h2>
    ${
      auctionRows.length
        ? `<div class="filter-strip" role="status">
            <span class="chip ok">${esc(liveN)} live</span>
            <span class="chip accent">${esc(bidN)} can bid</span>
            <span class="chip">${esc(endedN)} ended</span>
            <span class="chip">${esc(sorted.length)} shown</span>
            <span class="chip">Σ bid ${esc(fmtHdrn(bidSum))} HDRN</span>
            ${
              topBid
                ? `<span class="chip accent">Top #${esc(topBid.id)} · ${esc(fmtHdrn(topBid.bidAmount))}${
                    topBid.stake?.stakedHearts
                      ? ` · ~${esc(hdrnPerHex(topBid.bidAmount, topBid.stake.stakedHearts).toFixed(1))}/HEX`
                      : ""
                  }</span>`
                : ""
            }
            <label class="chip sort-chip"><input id="canBidOnly" type="checkbox" ${saved.canBidOnly ? "checked" : ""} /> Active bids</label>
            <label class="chip sort-chip"><input id="hideLoanedAuctions" type="checkbox" ${saved.hideLoanedAuctions ? "checked" : ""} /> Hide loaned</label>
            <label class="chip sort-chip">Find
              <input id="auctionQuery" type="search" value="${esc(saved.auctionQuery)}" placeholder="id / 0x…" aria-label="Find auction by id or address" style="width:8rem;padding:0.2rem 0.35rem" />
            </label>
            <label class="chip sort-chip">Sort
              <select id="auctionSort">
                <option value="live" ${saved.auctionSort === "live" ? "selected" : ""}>Live first</option>
                <option value="bid" ${saved.auctionSort === "bid" ? "selected" : ""}>Highest bid</option>
                <option value="return" ${saved.auctionSort === "return" ? "selected" : ""}>Best BID:MINT</option>
                <option value="return365" ${saved.auctionSort === "return365" ? "selected" : ""}>Best ~365d ret</option>
                <option value="id" ${saved.auctionSort === "id" ? "selected" : ""}>Newest id</option>
              </select>
            </label>
          </div>`
        : ""
    }
    <div class="grid">${
      sorted.length
        ? sorted.map(renderAuctionCard).join("")
        : `<div class="empty">${
            auctionRows.length
              ? "No auctions match Active bids filter."
              : 'Scan recent live window or a custom id range.<br/><button type="button" class="primary" id="scanFromEmpty" style="width:auto;margin-top:0.75rem">Scan recent now</button>'
          }</div>`
    }</div>
  `;
  boardEl.querySelector<HTMLInputElement>("#canBidOnly")?.addEventListener("change", (e) => {
    saved.canBidOnly = (e.target as HTMLInputElement).checked;
    persist();
    paintBoard();
  });
  boardEl.querySelector<HTMLInputElement>("#hideLoanedAuctions")?.addEventListener("change", (e) => {
    saved.hideLoanedAuctions = (e.target as HTMLInputElement).checked;
    persist();
    paintBoard();
  });
  boardEl.querySelector<HTMLInputElement>("#auctionQuery")?.addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    saved.auctionQuery = el.value;
    persist();
    const pos = el.selectionStart ?? el.value.length;
    paintBoard();
    const next = boardEl.querySelector<HTMLInputElement>("#auctionQuery");
    if (next) {
      next.focus();
      try {
        next.setSelectionRange(pos, pos);
      } catch {
        /* ignore */
      }
    }
  });
  boardEl.querySelector<HTMLSelectElement>("#auctionSort")?.addEventListener("change", (e) => {
    const v = (e.target as HTMLSelectElement).value;
    saved.auctionSort =
      v === "bid" || v === "id" || v === "return" || v === "return365" ? v : "live";
    persist();
    paintBoard();
  });
  boardEl.querySelector<HTMLButtonElement>("#scanFromEmpty")?.addEventListener("click", () => {
    scanRecentBtn.click();
  });
  bindWatchAuctionButtons();
  bindCopyButtons();
}

function bindCopyButtons() {
  boardEl.querySelectorAll<HTMLButtonElement>(".copy-addr").forEach((b) => {
    if (!b.dataset.label) b.dataset.label = b.textContent || "Copy";
    b.addEventListener("click", async () => {
      const addr = b.dataset.addr || "";
      if (!addr) return;
      try {
        await navigator.clipboard.writeText(addr);
        b.textContent = "Copied";
        setTimeout(() => {
          b.textContent = b.dataset.label || "Copy";
        }, 1200);
      } catch {
        b.textContent = "Copy failed";
      }
    });
  });
}

function bindWatchAuctionButtons() {
  boardEl.querySelectorAll<HTMLButtonElement>(".watch-auc").forEach((b) => {
    b.addEventListener("click", () => {
      const id = Number(b.dataset.id);
      if (!Number.isFinite(id)) return;
      if (saved.watchedAuctions.includes(id)) {
        saved.watchedAuctions = saved.watchedAuctions.filter((x) => x !== id);
      } else {
        saved.watchedAuctions = [id, ...saved.watchedAuctions].slice(0, 40);
      }
      persist();
      paintBoard();
    });
  });
}

async function ensureHexDay() {
  if (hexDay > 0) return hexDay;
  hexDay = (await loadHexGlobals(chainId())).currentDay;
  return hexDay;
}

async function loadHsis() {
  const addrs = parseAddresses(addrsEl.value);
  if (!addrs.length) {
    statusEl.textContent = "Paste a valid 0x address.";
    statusEl.classList.add("err");
    return;
  }
  persist();
  loadBtn.disabled = true;
  statusEl.classList.remove("err");
  statusEl.textContent =
    addrs.length > 1 ? `Loading HSIs for ${addrs.length} owners…` : "Loading HSIs…";
  summaryEl.hidden = true;
  boardEl.innerHTML = `<p class="empty">Loading HSIs…</p>`;
  try {
    const [hdrnDay, day] = await Promise.all([loadHdrnDay(chainId()), ensureHexDay()]);
    const batches = await Promise.all(addrs.map((user) => loadHsIs(chainId(), user, day)));
    hsiRows = batches.flat();
    let hearts = 0n;
    let shares = 0n;
    let loaned = 0;
    for (const r of hsiRows) {
      if (r.stakedHearts) hearts += r.stakedHearts;
      if (r.stakeShares) shares += r.stakeShares;
      if (r.isLoaned) loaned += 1;
    }
    summaryEl.hidden = false;
    summaryEl.innerHTML = `
      <div class="stat"><span>HEX day</span><b>${esc(day)}</b></div>
      <div class="stat"><span>HDRN day</span><b>${esc(hdrnDay)}</b></div>
      <div class="stat"><span>Owners</span><b>${esc(addrs.length)}</b></div>
      <div class="stat"><span>HSIs</span><b>${esc(hsiRows.length)}</b></div>
      <div class="stat"><span>Loaned</span><b>${esc(loaned)}</b></div>
      <div class="stat"><span>Staked HEX</span><b>${esc(fmtHex(hearts))}</b></div>
      <div class="stat"><span>Shares</span><b>${esc(fmtShares(shares))}</b></div>
    `;
    hsiRows = [...hsiRows].sort(
      (a, b) => (a.daysLeft ?? 99999) - (b.daysLeft ?? 99999) || a.index - b.index,
    );
    statusEl.textContent =
      addrs.length > 1
        ? `Loaded ${addrs.length} owners · ${hsiRows.length} HSIs · HEX day ${day} · HDRN day ${hdrnDay}.`
        : `Loaded ${shortAddr(addrs[0])} · HEX day ${day} · HDRN day ${hdrnDay}.`;
    document.title = `HSI Today · ${hsiRows.length} HSIs`;
    setTab("hsis");
  } catch (e) {
    statusEl.classList.add("err");
    statusEl.textContent = e instanceof Error ? e.message : String(e);
  } finally {
    loadBtn.disabled = false;
  }
}

async function runScan(fromId: number, toId: number) {
  scanBtn.disabled = true;
  scanRecentBtn.disabled = true;
  statusEl.classList.remove("err");
  statusEl.textContent = `Scanning auctions #${fromId}–#${toId}…`;
  boardEl.innerHTML = `<p class="empty">Scanning…</p>`;
  try {
    const day = await ensureHexDay();
    const wantLive = activeOnlyEl.checked;
    let rows = await scanLiquidations(chainId(), fromId, toId, {
      enrich: enrichEl.checked,
      hexDay: day,
      activeOnly: wantLive,
    });
    let note = "";
    if (wantLive && rows.length === 0) {
      rows = await scanLiquidations(chainId(), fromId, toId, {
        enrich: enrichEl.checked,
        hexDay: day,
        activeOnly: false,
      });
      note = " · no live in window; showing ended";
    }
    auctionRows = rows;
    const live = auctionRows.filter((r) => r.isLive).length;
    const bidable = auctionRows.filter((r) => r.canBid).length;
    statusEl.textContent = `${auctionRows.length} hits · ${live} live · ${bidable} can bid${note}`;
    document.title = `HSI Today · ${auctionRows.length} auctions`;
    setTab("auctions");
  } catch (e) {
    statusEl.classList.add("err");
    statusEl.textContent = e instanceof Error ? e.message : String(e);
  } finally {
    scanBtn.disabled = false;
    scanRecentBtn.disabled = false;
  }
}

tabs.forEach((t) =>
  t.addEventListener("click", () => setTab((t.dataset.tab as Saved["tab"]) || "auctions")),
);

loadBtn.addEventListener("click", () => void loadHsis());
watchAddBtn.addEventListener("click", () => {
  const addrs = parseAddresses(addrsEl.value);
  if (!addrs.length) return;
  const a = addrs[0];
  if (!saved.watch.some((x) => x.toLowerCase() === a.toLowerCase())) {
    saved.watch = [a, ...saved.watch].slice(0, 12);
  }
  persist();
  renderWatch();
  setTab("watching");
});

scanBtn.addEventListener("click", () => {
  persist();
  const fromId = Math.floor(Number(fromEl.value));
  const toId = Math.floor(Number(toEl.value));
  if (!(fromId >= 1) || !(toId >= 1)) {
    statusEl.textContent = "IDs must be ≥ 1.";
    statusEl.classList.add("err");
    return;
  }
  void runScan(fromId, toId);
});

let recentWindow = Math.max(1, Math.min(1000, saved.recentWindow || 120));

function paintWinPresets() {
  root.querySelectorAll<HTMLButtonElement>(".win-preset").forEach((b) => {
    const on = Number(b.dataset.win) === recentWindow;
    b.style.borderColor = on ? "var(--accent)" : "";
    b.style.color = on ? "var(--accent)" : "";
  });
}

root.querySelectorAll<HTMLButtonElement>(".win-preset").forEach((b) => {
  b.addEventListener("click", () => {
    recentWindow = Math.max(1, Math.min(1000, Number(b.dataset.win) || 120));
    saved.recentWindow = recentWindow;
    persist();
    paintWinPresets();
    statusEl.textContent = `Recent window set to ${recentWindow}.`;
  });
});
paintWinPresets();

scanRecentBtn.addEventListener("click", async () => {
  persist();
  scanBtn.disabled = true;
  scanRecentBtn.disabled = true;
  statusEl.classList.remove("err");
  statusEl.textContent = "Finding latest liquidation id…";
  boardEl.innerHTML = `<p class="empty">Finding high-water…</p>`;
  try {
    const day = await ensureHexDay();
    const wantLive = activeOnlyEl.checked;
    const win = recentWindow;
    let { highWater, rows } = await scanRecentLiquidations(chainId(), win, {
      enrich: enrichEl.checked,
      hexDay: day,
      activeOnly: wantLive,
    });
    let note = "";
    if (wantLive && highWater && rows.length === 0) {
      const fallback = await scanRecentLiquidations(chainId(), win, {
        enrich: enrichEl.checked,
        hexDay: day,
        activeOnly: false,
      });
      highWater = fallback.highWater;
      rows = fallback.rows;
      note = " · no live bid windows near high-water; showing recent ended";
    }
    fromEl.value = String(Math.max(1, highWater - win + 1));
    toEl.value = String(Math.max(1, highWater));
    auctionRows = rows;
    const live = rows.filter((r) => r.isLive).length;
    const bidable = rows.filter((r) => r.canBid).length;
    statusEl.textContent = highWater
      ? `High-water #${highWater} · last ${win} · ${rows.length} hits · ${live} live · ${bidable} can bid${note}${
          live === 0 && rows.length
            ? " · market quiet: no open bid windows in this window"
            : ""
        }`
      : "No liquidations found.";
    document.title = rows.length ? `HSI Today · ${rows.length} auctions` : "HSI Today";
    setTab("auctions");
  } catch (e) {
    statusEl.classList.add("err");
    statusEl.textContent = e instanceof Error ? e.message : String(e);
  } finally {
    scanBtn.disabled = false;
    scanRecentBtn.disabled = false;
  }
});

function syncExplorerLinks() {
  const base =
    chainId() === 1 ? "https://etherscan.io/address/" : "https://scan.pulsechain.com/address/";
  const hedron = root.querySelector<HTMLAnchorElement>("#hedronContract");
  const hsim = root.querySelector<HTMLAnchorElement>("#hsimContract");
  if (hedron) hedron.href = `${base}${HEDRON}`;
  if (hsim) hsim.href = `${base}${HSIM}`;
}

chainEl.addEventListener("change", () => {
  hexDay = 0;
  persist();
  syncExplorerLinks();
});
syncExplorerLinks();
activeOnlyEl.addEventListener("change", persist);
clearBoardBtn.addEventListener("click", () => {
  auctionRows = [];
  hsiRows = [];
  summaryEl.hidden = true;
  statusEl.classList.remove("err");
  statusEl.textContent = "Board cleared.";
  document.title = "HSI Today";
  paintBoard();
});

renderWatch();
paintBoard();
if (saved.addrs.trim()) void loadHsis();
else if (saved.tab === "auctions" && !auctionRows.length) {
  // Stranger cold-open: pull the recent window once so the board isn't empty theater.
  queueMicrotask(() => scanRecentBtn.click());
}

setInterval(() => {
  if (saved.tab !== "auctions" && saved.tab !== "watching") return;
  const nodes = boardEl.querySelectorAll<HTMLElement>(".countdown[data-deadline]");
  if (nodes.length) {
    nodes.forEach((el) => {
      const d = Number(el.dataset.deadline);
      if (Number.isFinite(d)) el.textContent = fmtCountdown(d);
    });
    return;
  }
  if (!auctionRows.length && !saved.watchedAuctions.length) return;
  paintBoard();
}, 15_000);
