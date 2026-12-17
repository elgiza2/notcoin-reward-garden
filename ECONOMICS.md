# FIGGO Mine economics — recalculated 2026-12-16

Hamza's correction: boxes were giving free figures (a perpetual mining
asset) instead of coins. Now: **boxes pay NOT only, figures are bought
with GRAM only** (one free BUBBLE starter kept). All reward numbers below
were recalculated against ad revenue so the app does not lose money.

## Assumptions (verify weekly, prices move)

- NOT ≈ $0.00023, GRAM (native TON) ≈ $0.72 → 1 GRAM ≈ 3,000 NOT.
- Ad CPM $0.5–1.5 per 1000 views (Monetag/direct link; AdsGram removed).
  Revenue per ad: **2.17 NOT** (low) / 4.35 (mid) / 6.52 (high).
- Budget rule: total expected payout per ad ≤ ~1 NOT, i.e. under half the
  low-end revenue, leaving margin for fill-rate gaps, gas and profit.
- Withdrawal gas: ~0.06 native TON attached per jetton send, excess
  returned; real cost is small but not zero — another reason for margin.

## The old leak (why this change)

Old blind box EV: 0.638 NOT/hour of mining rate = **15.32 NOT/day,
forever, per box** — free daily box included, unlimited ad boxes, plus
set multipliers up to ×2.7 and merging. One ad (2.17 NOT revenue) bought
a liability of 15.32 NOT/day. Lucky box also dropped figures 30% of the
time. That is the loss Hamza spotted.

## New numbers (expected value per action)

| Action | Old | New EV | Ad attached? |
|---|---|---|---|
| Daily box | figure (15.32 NOT/day forever) | **0.438 NOT** once | no (retention) |
| Ad box | figure | **0.438 NOT** | yes |
| Lucky box | 1.365 NOT + figure 30% | **0.645 NOT** | yes |
| Spin (ad) | 1.035 NOT | **0.477 NOT** | yes |
| Spin (daily free) | 1.035 NOT | **0.477 NOT** | no |
| Sponsored ad task | 3 NOT | **0.5 NOT** | yes |
| Normal task | 3 NOT | **0.5 NOT** | no (one-time each) |
| Ad milestones | 15/100 + 900/1000 = 1.05/ad | **5/100 + 50/1000 = 0.10/ad** | yes |
| Daily streak | 21.6/week (3.09/day) | **3/week (0.43/day)** | no |
| Invite reward | 3 NOT | **1 NOT** | brings a user |
| Referral offer tiers | 300/750/1800/4500 | **5/12/35/80** (≤0.8/ref) | brings users |

Worst ad path now: lucky box 0.645 + milestones 0.10 = **0.745 NOT paid
per 2.17 NOT low-end revenue (34%)**. Every other ad path is ≤0.6.
Free daily costs per active user: box 0.438 + spin 0.477 + streak 0.43
+ BUBBLE mining 0.48 ≈ **1.83 NOT/day ≈ $0.00042/day** — covered by a
single low-CPM ad view, and only paid to users who actually return.

## Figures (GRAM only)

Prices/rates unchanged: KAI 0.5 GRAM … DRIP GOLD 2800 GRAM, mining
1.2–1200 NOT/day. Payback is long (KAI: 1500 NOT-equiv ÷ 1.2/day ≈
1250 days), so figure sales are pure margin for us but a hard sell —
flagged for Hamza, not changed without his order. Free BUBBLE once:
0.48 NOT/day ≈ $0.00011/day, negligible, kept as the starter hook.
Merging bought duplicates is safe (3 copies always mine more than the
merged one; no rate exploit). Figures dropped by old boxes stay owned —
no clawback — but no new free figures are issued.

## Pool gate warning (unchanged, needs Hamza's decision)

Withdrawals have NO pool gate (removed 2026-12-16): gated only by payout wallet balance. Pool = admin accounting only.
Ad revenue is only logged manually in /101. If gross ad revenue is
logged as profit, the pool covers 10% of it while rewards above pay out
~34% of low-end revenue — balances will queue at withdrawal even though
the business is profitable. To pay rewards in full, either log ad
revenue net of the reward share or raise POOL_SHARE for ad profit.
Not changed here: it is Hamza's 10% model from Bo.

## Paid shop offers (2026-12-16, 7 days)
- Figures 50% OFF in GRAM (KAI 0.25 … DRIP GOLD 1400); payback still
  600+ days of mining, so no loss. Starter bundle KAI+VOLT 1 GRAM (was 2.5).
- Premium box 0.05 GRAM (=150 NOT equiv), prizes 20–6000 NOT, EV 91.5
  (61% RTP). 10-pack 0.4 GRAM, EV 915/1200 (76%).
- Mega spin 0.02 GRAM (=60), prizes 0–2000 NOT, EV 35.8 (60% RTP).
  10-pack 0.16 GRAM, EV 358/480 (75%).
- EV is below price on every paid offer; house edge covers gas/pool.

## Contests (2026-12-16, 14-day cycles)
- Two contests: top inviters (friends who joined) and top click-verified ad watchers. Top-10 split 40/25/15/10/5/2/1/1/0.5/0.5%.
- Prize per contest = min(10,000 NOT, 5% of period logged profit); both together = 10% of profit = the payout pool share, so prizes can never exceed what the pool funds — no loss even at zero profit (prize 0).
- Auto close + credit on tick/page load, claim-guarded, winner row unique per rank.

## Strong mining rates (2026-12-16, Hamza order)
Rates ×10 paid figures, BUBBLE ×5: BUBBLE 0.1/h (2.4/day free ≈ $0.00055/day, covered by 1 low-CPM ad), KAI 0.5/h (12/day), VOLT 1.2/h (28.8/day), PIXEL 3/h (72/day), RIN 7/h (168/day), ORBIT 15/h (360/day), ONI 35/h (840/day), DRIP 80/h (1920/day), ONI X 200/h (4800/day), DRIP GOLD 500/h (12000/day).
Payback at full price: KAI 1500÷12=125d, VOLT 6000÷28.8=208d, PIXEL 24000÷72=333d, higher tiers 300–700d. At 50% offer KAI payback 62d — still >2 months before buyer recovers price, house keeps margin; set multipliers (max ×2.7 full collection) shorten but require owning all figures (total price huge). No loss in first months; monitor payout wallet.


## Figure rebalance (2026-12-17, Hamza: mining <1% of price)
Real prices checked: NOT $0.000223, TON/GRAM $1.60 => 1 GRAM ≈ 7,200 NOT (was wrongly 3,000 at $0.72). At real price KAI mined 12 NOT/day vs 0.5 GRAM = 3,600 NOT equiv = 0.33%/day; top tiers ~0.14%/day.
Fix both sides: prices cut ~5-6x AND rates raised, so EVERY paid figure mines exactly **2.5% of its full price per day** (payback 40d full, 20d at 50% offer; set multipliers shorten for full collections).
KAI 0.1 GRAM, 18/day | VOLT 0.4, 72/day | PIXEL 1.5, 270/day | RIN 5, 900/day | ORBIT 12, 2,160/day | ONI 30, 5,400/day | DRIP 75, 13,500/day | ONI X 180, 32,400/day | DRIP GOLD 450, 81,000/day. BUBBLE free 2.4/day unchanged.
Bundle KAI+VOLT 0.4 GRAM (90/day, payback 32d). NOT_PER_NATIVE 3000->7200; premium box 0.02 / pack 0.18, mega spin 0.01 / pack 0.08 GRAM keep EV below price (RTP 50-71%).
Warning: after payback each figure is pure payout liability; fund payout wallet from figure sales + ads, monitor weekly. Existing owners get new rates automatically (collection rate from SERVERS).

## Verification fee removed (2026-12-17, Hamza order)
The one-time 0.05 GRAM verification gate is gone: everyone earns free
immediately, existing/new users auto-verified server-side, invite reward
(+1 NOT) and referral-offer / invites-contest counts are based on joined
users only. Cost of the change: lose 0.05 GRAM (~360 NOT equiv at
7,200 NOT/GRAM) of revenue per user, and free daily rewards (box 0.438 +
spin 0.477 + streak ~0.43 + BUBBLE mining 2.4 ≈ 3.7 NOT/day/user) plus
invite/offer payouts are now farmable by fake accounts with no payment
friction; withdrawals under 10 NOT still auto-send. Watch payout wallet
and referral farms; contest entry (0.5 GRAM), figure/box purchases and
>=10 NOT fraud review unchanged.
