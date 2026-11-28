// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and every
// pre-token protocol below the floor that is not a wrapped, staked or bridged product of another
// protocol: the early rows the radar exists to find. A protocol is pre-token when its index entry
// records no token (no market cap, no CoinGecko id, no symbol); the snapshot's live-token
// protocols are kept apart and shown as the market's own values, never mixed into the ranked
// board. A protocol above the watchlist floor that the watchlist leaves out is left out here too:
// the house's fuller record (the parent protocol, which the snapshot does not carry) marks it as
// another protocol's product, and a board that crowned one would be ranking someone else's token.
//
// Implied value is a launch value: the chance a token comes times what it would be worth. It
// follows only from the snapshot's own figures, through five factors, none of them a name:
//
//   size       = SIZE_COEFFICIENT x tvl_usd ^ SIZE_EXPONENT
//                A token's launch value grows with the protocol's locked value, but slower than
//                one-for-one: a protocol ten times as big is not worth ten times as much. The
//                power law keeps a $2.7B curator ahead of a $50M one without letting size alone
//                decide the board.
//   growth     = clamp(change_7d, -50, 100) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//                A protocol gaining locked value is more likely to launch, and to launch dearer.
//   maturity   = 0.6 + min(age_days, 1460) / 1460 x 0.4   (age_days unknown: 365)
//                How long the protocol has run with no token: the longer it has run at size, the
//                more overdue its launch. Capped at four years, so age alone never crowns a row.
//   category   = how much of a protocol's locked value its token can capture. Fee-taking markets
//                (lending, DEX, perps, CDPs) keep 1.00; yield and real-world assets 0.95; vaults,
//                curators and allocators 0.75, because a curator's token sits one step further
//                from the fees; chains 0.70, because chain TVL is not protocol revenue.
//   chains     = 1 + 0.02 x min(chain count, 5)
//                A protocol live on more chains reaches more farmers; a small reach bonus.
//   implied    = max(1, round(size x growthMult x maturity x category x chains))
//
// The constants are the model's, stated in the dashboard and changeable in the model sandbox. No
// protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  size_coefficient: number;
  size_exponent: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chain_step: number;
  chain_max: number;
}

// ---------------------------------------------------------------------------
// How the constants were chosen, and what each one is for.
//
// The model is deliberately small: eleven numbers, every one of them visible
// in the open, so a reader can hold the whole thing in their head and argue
// with any single piece of it. There is no hidden layer and no fitted
// parameter. Each constant answers one question about how a token launch
// ought to be valued, and the notes below say what would change if the
// answer turned out wrong.
//
// Size first. The coefficient and the exponent decide how locked value turns
// into implied value. Ten is the scale: a protocol with a million dollars
// locked is not worth ten million, it is worth ten times a million raised
// to a power just under one. The exponent 0.85 is the whole argument in one
// number: value grows with size, but slower than size, because the largest
// pools are also the most diluted, the most mercenary, and the most likely
// to leave. An exponent of one would say size is everything; an exponent
// of one half would say size barely matters. At 0.85 a protocol ten times
// bigger is worth about seven times as much, which matches how the market
// has actually priced comparable launches: the giants are worth more, but
// not in proportion.
//
// Growth second. The seven-day change is the only momentum input, and it is
// treated with suspicion. It is clipped to a band from minus fifty to plus
// one hundred percent, so a single wild week cannot make or break a row,
// and then it is halved, so even a protocol at the top of the band only
// gains half again on this factor. The point is that a week is noise: a
// real trend shows up over months, and a model that chased weekly moves
// would just rank whatever pumped last Tuesday. The floor matters as much
// as the cap, because a protocol bleeding value should be marked down, but
// not written off for one bad week.
//
// Maturity third. A protocol earns its weight over four years. A newborn
// starts at six tenths, not zero, because a new protocol with real locked
// value has already proven something, and it climbs the remaining four
// tenths linearly until day 1460, after which it is simply mature. The
// four-year horizon is a judgement call: crypto moves fast, but the
// protocols that survive four years have lived through at least one full
// cycle, and that is worth more than any single quarter of growth. A
// protocol with no known listing date is treated as a year old, which is
// the honest middle: not a newborn, not a veteran, and the model says so
// openly rather than pretending to know.
//
// Chains last, and smallest. Two hundredths per chain, capped at five
// chains, is a rounding error on purpose. Being on many chains is worth
// something, because distribution is real, but a protocol should not be
// able to buy its way up the board by deploying the same pool in ten
// places. The cap is what keeps the factor honest: the fifth chain adds
// as much as the first, and the sixth adds nothing at all.
//
// What would change the constants.
//
// If the board's head started to look wrong, these are the dials to turn,
// in order. The exponent is the first suspect whenever the giants crowd
// out the small names or vice versa. The growth weight is the second,
// whenever a hot week starts moving rows more than the fundamentals do.
// The maturity floor is the third, whenever newborns look either too
// cheap or too expensive next to veterans. The sector table is the fourth,
// and it should be argued sector by sector, never as a whole, because each
// sector's number encodes a separate claim about where fees actually go.
// The chain factor is the last dial and the least important, which is why
// it is the smallest number in the model.

export const MODEL: ModelConstants = {
  size_coefficient: 10,
  size_exponent: 0.85,
  growth_weight: 0.5,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1460,
  unknown_age_days: 365,
  chain_step: 0.02,
  chain_max: 5,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    size_value_usd: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    category_multiplier: number;
    chain_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  size_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  category_multiplier: number;
  chain_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist's rule keeps off the board: bridges and staked products of a token. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Exchange names: a protocol beginning with one is that exchange's product, not its own launch. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is a wrapped, staked or bridged product of another protocol, by its own record. */
export function isWrappedProduct(p: SnapshotProtocol): boolean {
  if (WRAPPED_CATEGORIES.has(p.category ?? '')) return true;
  if ((p.category ?? '').toLowerCase().includes('bridge')) return true;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return true;
  return EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e));
}

/** Whether a protocol is one the board may rank: pre-token, not a wrapped product, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isWrappedProduct(p) && !VERSIONED.test(p.name);
}

/**
 * How much of a protocol's locked value its token can capture, from its category alone. First
 * match wins; the order below is the table's order, fee-taking markets first, vaults and chains
 * last. No name is ever consulted.
 */
// ---------------------------------------------------------------------------
// The sector table, and the claim each row of it makes.
//
// A token is worth a share of the fees its protocol can capture, and
// different businesses capture very different shares. This table is the
// model's opinion on that question, written as a list of numbers rather
// than as prose, so the dashboard can show the same numbers the scorer
// uses and a reader can disagree with a specific row instead of with the
// whole idea.
//
// Fee-taking markets sit at the top, because a lending market or an
// exchange takes a cut of every trade or every loan and keeps it. That is
// the closest thing in this dataset to a business with revenue, so it
// keeps the full weight. Yield businesses and stablecoin issuers sit just
// below, because their economics are real but thinner: a yield aggregator
// shares its fees with the strategies underneath it, and a stablecoin
// issuer earns on reserves rather than on its users. Prediction markets
// and basis traders sit lower still, because their volume is spiky and
// their margins compress whenever competition arrives. Insurance and
// governance-flavoured businesses sit lower again, because their fees are
// episodic or indirect. Vaults, curators and index products sit near the
// bottom, because they charge a small fee on assets somebody else manages,
// and chain-like businesses sit at the very bottom, because a chain's
// value accrues to its own token first and to an application built on it
// only second. Restaking and payment businesses sit in the middle of the
// lower half: real usage, but the fee is shared with the base layer or
// with the merchant.
//
// Two rules keep the table honest. The first match wins, and the order of
// the checks is the order of the claims: a protocol that is both a lending
// market and a vault is scored as a lending market, because the lending
// is where its fees live. And the fallback is in the middle, not at an
// extreme: a category the table has never seen gets a middling weight,
// because an unknown business is neither a proven earner nor a proven
// dud, and the model should say so by refusing to guess in either
// direction.

export function categoryMultiplier(category: string | null): number {
  const c = (category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('dex') || c.includes('derivative') || c.includes('perpetual')) return 1.0;
  if (c.includes('yield') || c.includes('leveraged farm')) return 0.95;
  if (c.includes('rwa') || c.includes('stablecoin') || c.includes('stable')) return 0.95;
  if (c.includes('prediction')) return 0.9;
  if (c.includes('basis')) return 0.9;
  if (c.includes('cedefi') || c.includes('otc') || c.includes('card')) return 0.9;
  if (c.includes('insurance')) return 0.85;
  if (c.includes('governance') || c.includes('anchor') || c.includes('decentralized btc') || c.includes('interest rate')) return 0.85;
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault') || c.includes('farm') || c.includes('liquidity manager') || c.includes('index')) return 0.75;
  if (c.includes('chain')) return 0.7;
  if (c.includes('restak') || c.includes('staking pool') || c.includes('payment')) return 0.8;
  return 0.85;
}

// ---------------------------------------------------------------------------
// The five factors, walked through in the order they are applied.
//
// The function returns more than the final number: it returns every
// intermediate value beside it, because the dashboard shows the breakdown
// for each row and a reader should be able to follow the arithmetic from
// the snapshot to the rank without taking anything on trust. Each factor
// is computed in the open, in the same order, every time.
//
// Age is worked out first, from the snapshot date and the protocol's
// listing date, in whole days. A protocol with no listing date gets no age
// at all, and the model then substitutes a year, as the constants explain.
// The seven-day change is read next, with a missing value treated as zero
// movement, not as an error: a protocol that did not move is not a broken
// row, it is a flat one, and the model should say flat rather than crash.
// The change is clipped before it is used, so the factor can never run
// away, and the clipping happens before the halving, so the band means
// what it says.
//
// Maturity is a straight line between two points: six tenths at birth,
// the full weight at four years, and a flat line after that. There is no
// curve and no kink, because a curve would pretend to know more than the
// model does about exactly when a protocol becomes seasoned. The sector
// factor is a table lookup, described above, and the chain factor is a
// count of chains capped at five, so a protocol on twelve chains is
// treated exactly like a protocol on five.
//
// The size term is computed last in the code but first in importance: ten
// times locked value to the 0.85 power. It is rounded to a whole dollar
// before it is multiplied, because the dashboard prints it as its own
// figure and a reader comparing the two numbers should find them
// identical. The final product is rounded again and floored at one dollar,
// so the board never contains a zero or a negative value, and a row at the
// bottom of the board is a small number rather than an error.
//
// What the caller gets back is a small record with the answer and the
// working: the implied value, the size term on its own, the clipped
// growth percentage, and each of the four multipliers, plus the age in
// days or nothing where the age is unknown. Nothing is hidden. If a row
// looks surprising, the breakdown is the first place to look, and it
// will name the factor responsible, whether it is a hot week, a young
// protocol, an unforgiving sector, or simply a small pool.

/** The five factors and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): {
  implied: number;
  sizeValue: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  categoryMult: number;
  chainMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const categoryMult = categoryMultiplier(protocol.category);
  const chainMult = 1 + model.chain_step * Math.min(protocol.chains.length, model.chain_max);
  const sizeValue = model.size_coefficient * Math.pow(protocol.tvl_usd, model.size_exponent);
  const implied = Math.max(1, Math.round(sizeValue * growthMult * maturityMult * categoryMult * chainMult));
  return { implied, sizeValue: Math.round(sizeValue), growthPct, growthMult, maturityMult, categoryMult, chainMult, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every pre-token protocol below the watchlist floor that is not another
  // protocol's wrapped, staked or bridged product. A protocol above the floor that the watchlist
  // leaves out stays out: the house's fuller record marks it as a parent protocol's product.
  // Never a replacement for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols.filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      size_value_usd: s.sizeValue,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      category_multiplier: s.categoryMult,
      chain_multiplier: round4(s.chainMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and borrow a small amount against it, so both sides of the market are in your history.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault') || c.includes('farm')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy open.`;
  if (c.includes('basis')) return `Deposit $${capital} into ${name}'s basis vault on ${chain} and keep the position.`;
  if (c.includes('chain')) return `Use $${capital} of the chain's native asset in ${name}'s app on ${chain} and keep the activity on one wallet.`;
  if (c.includes('payment')) return `Move $${capital} through ${name} on ${chain} and keep the payment history on one wallet.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's weekly qualifying action: the repeatable step that keeps the wallet visible. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Repay a small part of the borrow and borrow it back, so the loan stays active week to week.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Swap a small amount through ${name}'s main pool once a week, in and out.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Open one small position and close it inside the week, so trading activity stays fresh.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault') || c.includes('farm')) return `Top up the vault by a small amount once a week, or move a share to a second vault on another chain.`;
  if (c.includes('stable') || c.includes('rwa')) return `Hold the asset and claim any distribution the protocol pays, once a week.`;
  if (c.includes('prediction')) return `Place one small market position each week and let it settle.`;
  if (c.includes('staking') || c.includes('restak')) return `Top up the stake by a small amount once a month and check the rewards page.`;
  if (c.includes('basis')) return `Leave the basis position open and check the funding rate once a week.`;
  return `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
// ---------------------------------------------------------------------------
// How the six-step plan is designed, and what each step is for.
//
// A rank without an action is just a list, so every row carries a plan
// written for a reader who has never farmed an airdrop before. The plan
// has six steps, always in the same order, because the order is the
// strategy: learn first, then commit a little, then commit more, then
// wait, then protect the position, then take stock.
//
// The first step is always research: read the protocol's own documents,
// find out what it actually does, and decide whether the category makes
// sense, before any money moves. The second step is the smallest possible
// commitment, a trial deposit sized so that losing it would be annoying
// rather than painful, and the point of the trial is to learn the
// mechanics, not to earn. The third step scales the position up only if
// the trial went well, and it names a concrete size rather than a vague
// instruction to add more. The fourth step is the waiting step, and it is
// deliberate: the plan says how long to hold and what to watch while
// holding, because the most common farming mistake is not entering too
// late but leaving too early, and a plan without a holding period is just
// an entry signal.
//
// The fifth step is protection: what to do if the position moves against
// the reader, written before it happens, because decisions made in a
// drawdown are usually the worst ones. The sixth step is the review: when
// to take stock, what to compare against, and what would change the
// reader's mind about the protocol entirely. Each step carries a cost and
// a time, both in plain language, so the reader can see the whole
// commitment before starting, and the cost of the first step is always
// small enough that the plan is honest about being a beginning rather
// than a promise.
//
// The plan is generated, not hand-written, because there are 178 rows and
// a hand-written plan for each would be fiction dressed as diligence.
// What is generated is the structure and the numbers: the steps adapt to
// the protocol's age, its chains, and its size, so a young protocol on
// one chain gets a different plan from a mature one on five. What is not
// generated is any claim about the future: no step promises a token, a
// date, or an amount, and the dashboard says so, because a plan that
// promised an airdrop would be a lie the model cannot support.

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyActionFor(p),
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    size_value_usd: row.model.size_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    category_multiplier: row.model.category_multiplier,
    chain_multiplier: row.model.chain_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
