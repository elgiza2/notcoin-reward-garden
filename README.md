# FIGGO Mine

FIGGO Mine: blind-box vinyl figures mining NOT (Notcoin). Pages: Figures
(collection + GRAM figure shop) / Tasks (tasks + referral) / Boxes (blind +
lucky boxes, spin, streak) / Wallet. Verification fee 0.05 GRAM, no withdrawal fee or
minimum, automatic jetton withdrawals up to 360 NOT (0.05 GRAM equivalent at the internal
7,200 NOT/GRAM rate; above 360 NOT held for owner/admin review in /101, with no
caps/fraud/pool/reserve/global hold at or below the ceiling), internal profit
pool, English default. FIGGO street-poster design: loud flat flood colours,
giant white italic words, chunky vinyl figures that ARE the mining tiers
(BUBBLE, KAI, VOLT, PIXEL, RIN, ORBIT, ONI, DRIP, plus ONI X / DRIP GOLD).
Figures are bought with GRAM only; NOT is withdrawal-only.

Lovable: https://lovable.dev/projects/07e8e344-ad62-4a6e-8584-69af3907c27a
Site: https://notcoin-reward-garden.lovable.app
Bot: @micaxabot

## Setup checklist

1. Run `nrg-schema.sql` once in Supabase project **Apps 1** (fresh `nrg_`
   tables; RLS on, service-role only). Do not touch other apps' tables.
2. Lovable secrets:
   - `NRG_SUPABASE_URL`, `NRG_SUPABASE_PUBLISHABLE_KEY`,
     `NRG_SUPABASE_SERVICE_ROLE_KEY`
   - `NRG_BOT_TOKEN`
   - `PAYOUT_WALLET_MNEMONIC` (funded payout wallet with NOT + native gas;
     never commit it — withdrawals cannot send without it)
   - `TONCENTER_API_KEY` (optionally `TONAPI_KEY`)
   - `PAYOUT_RETRY_KEY` (setup / payout-retry / community endpoints)
   - `WITHDRAWALS_CHANNEL_ID`, `COMMUNITY_CHANNEL_ID` (optional; bot admin)
   - Optional AI fraud review: `AI_REVIEW_API_KEY` (+ URL/model)
3. Publish in Lovable, then apply the bot profile (name "FIGGO Mine",
   description, short description, "Mine NOT" menu button, commands and the
   webhook with its secret) in one keyed call:
   `POST /api/public/zro/setup` with header `x-retry-key: <PAYOUT_RETRY_KEY>`
   (or `sha256("nrg-payout-retry:" + NRG_BOT_TOKEN)`).
4. Verify health `GET /api/public/zro/bot`, then /start, one ad box, one
   withdrawal.

Notes: Monetag zone + direct ad link only (AdsGram removed). Referral offer
window 2026-12-16 → 2026-12-23 (`OFFER_START`/`OFFER_END` in
`src/lib/nrg-economy.ts`).
