# HSI Today

Read-only Hedron HSI viewer and liquidation auction probe for Ethereum and PulseChain.

Sister: [Bake HEX Today](https://github.com/ihelpmaybe/bake-hex-today). Shared kit: [bake-family-kit](https://github.com/ihelpmaybe/bake-family-kit). Distinct from **HSI Watch**.

## Clone (siblings)

```bash
git clone https://github.com/ihelpmaybe/bake-family-kit.git
git clone https://github.com/ihelpmaybe/bake-hex-today.git
git clone https://github.com/ihelpmaybe/hsi-today.git
cd hsi-today && npm install
```

## Run

```bash
npm install
npm run dev
```

Smoke (Pulse RPC + liquidation high-water):

```bash
npm run smoke
```

Build:

```bash
npm run build
```

## Features

- Watching / Auctions / HSIs boards (keys `1` `2` `3`)
- Recent + custom id scans; live = wall-clock bid window (not stuck `isActive`)
- Mintable HDRN, BID:MINT, Est ICOSA, ~365d return sorts
- Multi-owner HSI load; watch pins for auctions and addresses
- HDRN / ICOSA / WAATSA charts stay on hedron.today — this face is the auction / bag board

## Honest model

- Public RPC reads via viem — no bids, loans, or wallet connect.
- Auction discovery probes on-chain liquidation ids (counter is private).
- Quiet markets near high-water may show only ended auctions — that is on-chain truth.
- Not financial advice.

## Docs

- `SECURITY.md` — reporting
- `LICENSE` — MIT
- `teach/COURSE.md` — short walkthrough
