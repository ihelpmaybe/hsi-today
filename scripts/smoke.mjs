import {
  estimateMintableHdrn,
  findLiquidationHighWater,
  loadHdrnDay,
  loadHexGlobals,
  scanRecentLiquidations,
} from "../../bake-family-kit/src/index.ts";

const [hdrnDay, hex] = await Promise.all([loadHdrnDay(369), loadHexGlobals(369)]);
if (!(hdrnDay > 0) || !(hex.currentDay > 0)) {
  throw new Error(`bad days hdrn=${hdrnDay} hex=${hex.currentDay}`);
}
const high = await findLiquidationHighWater(369, 30_000);
const recent = await scanRecentLiquidations(369, 40, {
  enrich: true,
  hexDay: hex.currentDay,
  activeOnly: false,
});
const live = recent.rows.filter((r) => r.isLive).length;
const canBid = recent.rows.filter((r) => r.canBid).length;
const withMint = recent.rows.filter((r) => r.stake?.mintableHdrn != null).length;
const withIcosa = recent.rows.filter((r) => (r.stake?.estIcosa ?? 0) > 0).length;
if (recent.rows.length && withMint === 0) {
  throw new Error("enrich returned rows but zero mintableHdrn — share() path broken");
}
const sample = recent.rows.find((r) => r.stake?.mintableHdrn != null);
// Deterministic formula check (hedron.today shareUnits scale).
const unit = estimateMintableHdrn({
  stakeShares: 1_000_000_000_000n, // 1000 shareUnits
  lockedDay: 0,
  stakedDays: 100,
  hexDay: 50,
  mintedDays: 10,
  launchBonus: 0,
});
// mintableDays=40 · shareUnits=1000 → 40_000
if (Math.abs(unit - 40_000) > 0.001) {
  throw new Error(`mintable formula drift: ${unit}`);
}
console.log(
  JSON.stringify({
    ok: true,
    hdrnDay,
    hexDay: hex.currentDay,
    highWater: high,
    recent: recent.rows.length,
    live,
    canBid,
    withMint,
    withIcosa,
    sampleMint: sample?.stake?.mintableHdrn ?? null,
    sampleIcosa: sample?.stake?.estIcosa ?? null,
    sampleBid: sample ? sample.bidAmount.toString() : null,
  }),
);
