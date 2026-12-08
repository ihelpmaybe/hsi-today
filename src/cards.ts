import {
  type HsiRow,
  type LiquidationRow,
  esc,
  bidMintReturn,
  estimateMintableForward,
  fmtBidMintRatio,
  fmtHdrn,
  fmtHdrnNumber,
  fmtHex,
  fmtHexDay,
  fmtShares,
  hdrnPerHex,
  shortAddr,
} from "bake-family-kit";

export function fmtWhen(sec: number): string {
  try {
    return new Date(sec * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  } catch {
    return String(sec);
  }
}

export function fmtCountdown(deadlineSec: number): string {
  const left = deadlineSec - Math.floor(Date.now() / 1000);
  if (left <= 0) {
    const ago = Math.abs(left);
    const d = Math.floor(ago / 86_400);
    const h = Math.floor((ago % 86_400) / 3600);
    if (d > 30) return `ended ${Math.floor(d / 30)}mo ago`;
    if (d > 0) return `ended ${d}d ago`;
    if (h > 0) return `ended ${h}h ago`;
    return "ended";
  }
  const d = Math.floor(left / 86_400);
  const h = Math.floor((left % 86_400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function hsiCard(r: HsiRow, bagShares: bigint, explorerAddr: (a: string) => string): string {
  const soon = r.daysLeft != null && r.daysLeft <= 14;
  const bagPct =
    r.stakeShares != null && bagShares > 0n
      ? (Number((r.stakeShares * 10_000n) / bagShares) / 100).toFixed(1)
      : null;
  return `
    <article class="card${soon ? " active" : ""}">
      <h3>
        ${esc(shortAddr(r.hsiAddress))}
        <span class="badge">${esc(r.kind)}</span>
        ${r.isLoaned ? '<span class="badge loaned">loaned</span>' : ""}
        ${soon ? '<span class="badge watch">ending soon</span>' : ""}
      </h3>
      <dl>
        ${r.owner ? `<dt>Owner</dt><dd>${esc(shortAddr(r.owner))}</dd>` : ""}
        <dt>Stake</dt><dd>${esc(r.stakeId ?? "—")}</dd>
        <dt>Staked HEX</dt><dd>${r.stakedHearts != null ? esc(fmtHex(r.stakedHearts)) : "—"}</dd>
        <dt>Shares</dt><dd>${r.stakeShares != null ? `${esc(fmtShares(r.stakeShares))}${bagPct ? ` · ${esc(bagPct)}% of bag` : ""}` : "—"}</dd>
        <dt>Left</dt><dd>${r.daysLeft != null ? `${esc(r.daysLeft)}d` : "—"}${r.endDay != null ? ` · ~${esc(fmtHexDay(r.endDay))}` : ""}</dd>
        ${
          r.mintableHdrn != null
            ? `<dt>Mintable HDRN</dt><dd>~${esc(fmtHdrnNumber(r.mintableHdrn))}${
                r.mintedDays != null && r.stakedDays != null
                  ? ` · minted ${esc(r.mintedDays)}/${esc(r.stakedDays)}d`
                  : ""
              }</dd>`
            : ""
        }
        ${r.tokenId != null ? `<dt>NFT</dt><dd>#${esc(r.tokenId)}</dd>` : ""}
        ${r.isLoaned && r.paymentsMade != null ? `<dt>Loan payments</dt><dd>${esc(r.paymentsMade)}</dd>` : ""}
        <dt>Explorer</dt><dd><a href="${esc(explorerAddr(r.hsiAddress))}" target="_blank" rel="noopener">Open</a></dd>
      </dl>
      ${
        r.progressPct != null
          ? `<div class="bar"><i style="width:${esc(r.progressPct)}%"></i></div><div class="bar-meta">${esc(r.progressPct)}% complete</div>`
          : ""
      }
      <button type="button" class="ghost copy-addr" data-addr="${esc(r.hsiAddress)}" style="margin-top:0.55rem">Copy address</button>
    </article>
  `;
}

export function auctionCard(
  r: LiquidationRow,
  opts: {
    watched: boolean;
    isTop: boolean;
    explorerAddr: (a: string) => string;
  },
): string {
  const s = r.stake;
  return `
    <article class="card${r.isLive ? " active" : ""}${r.canBid ? " bidable" : ""}${opts.isTop ? " top-bid" : ""}">
      <h3>
        Auction #${esc(r.id)}
        ${r.canBid ? '<span class="badge active">can bid</span>' : r.isLive ? '<span class="badge watch">live</span>' : '<span class="badge">ended</span>'}
        ${opts.isTop ? '<span class="badge active">top bid</span>' : ""}
        ${opts.watched ? '<span class="badge watch">watching</span>' : ""}
      </h3>
      <dl>
        <dt>HSI</dt><dd>${esc(shortAddr(r.hsiAddress))}</dd>
        <dt>Current bid</dt><dd>${esc(fmtHdrn(r.bidAmount))} HDRN</dd>
        <dt>Bidder</dt><dd><a href="${esc(opts.explorerAddr(r.liquidator))}" target="_blank" rel="noopener">${esc(shortAddr(r.liquidator))}</a></dd>
        ${s?.stakedHearts != null ? `<dt>Staked HEX</dt><dd>${esc(fmtHex(s.stakedHearts))}</dd>` : ""}
        ${s?.stakeShares != null ? `<dt>Shares</dt><dd>${esc(fmtShares(s.stakeShares))}</dd>` : ""}
        ${s?.daysLeft != null ? `<dt>Stake left</dt><dd>${esc(s.daysLeft)}d</dd>` : ""}
        ${s?.progressPct != null ? `<dt>Stake progress</dt><dd>${esc(s.progressPct)}%</dd>` : ""}
        ${s?.isLoaned ? `<dt>Loan</dt><dd>loaned${s.paymentsMade != null ? ` · ${esc(s.paymentsMade)} payments` : ""}</dd>` : ""}
        ${
          s?.stakedHearts != null && s.stakedHearts > 0n
            ? `<dt>HDRN / HEX</dt><dd>~${esc(hdrnPerHex(r.bidAmount, s.stakedHearts).toFixed(2))}</dd>`
            : ""
        }
        ${
          s?.mintableHdrn != null
            ? `<dt>Mintable HDRN</dt><dd>~${esc(fmtHdrnNumber(s.mintableHdrn))}</dd>
               <dt>BID:MINT</dt><dd>${esc(fmtBidMintRatio(r.bidAmount, s.mintableHdrn))}</dd>`
            : ""
        }
        ${
          s?.estIcosa != null && s.estIcosa > 0
            ? `<dt>Est ICOSA</dt><dd>~${esc(s.estIcosa.toFixed(4))}</dd>`
            : ""
        }
        ${
          s?.mintableHdrn != null && s.stakeShares != null && s.launchBonus != null
            ? (() => {
                const m365 = estimateMintableForward(
                  s.mintableHdrn,
                  s.stakeShares,
                  s.launchBonus,
                  365,
                );
                const ret = bidMintReturn(r.bidAmount, m365);
                return `<dt>~365d mint</dt><dd>~${esc(fmtHdrnNumber(m365))} · ret ${esc(ret.toFixed(2))}×</dd>`;
              })()
            : ""
        }
        <dt>Bid deadline</dt><dd>${esc(fmtWhen(r.bidDeadline))}</dd>
        <dt>Time left</dt><dd class="countdown" data-deadline="${esc(r.bidDeadline)}">${esc(fmtCountdown(r.bidDeadline))}</dd>
        <dt>Explorer</dt><dd><a href="${esc(opts.explorerAddr(r.hsiAddress))}" target="_blank" rel="noopener">Open HSI</a></dd>
      </dl>
      <div class="row2" style="margin-top:0.55rem;gap:0.4rem">
        <button type="button" class="ghost watch-auc" data-id="${esc(r.id)}">
          ${opts.watched ? "Unwatch" : "Watch auction"}
        </button>
        <button type="button" class="ghost copy-addr" data-addr="${esc(r.hsiAddress)}">Copy HSI</button>
      </div>
    </article>
  `;
}
