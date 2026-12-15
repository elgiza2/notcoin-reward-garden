# Gram Garden

FIGGO Mine: blind-box vinyl figures distributing NOT (Notcoin), merged pages (Figures+Earn+Friends+Wallet), no activation/withdrawal fees, auto jetton withdrawals.
verification, automatic withdrawals with anti-scam review and internal
profit pool, English default), FIGGO street-poster design: loud flat flood
colours, giant white italic words, and chunky vinyl figures on black bases
that ARE the mining tiers (BUBBLE pink, KAI red, VOLT green, PIXEL purple,
RIN olive, ORBIT blue, ONI red, DRIP yellow, plus ONI X / DRIP GOLD).

Lovable: https://lovable.dev/projects/07e8e344-ad62-4a6e-8584-69af3907c27a
Site (expected): https://notcoin-reward-garden.lovable.app

## Setup checklist

1. Run `nrg-schema.sql` once in Supabase project **Apps 1** (fresh `nrg_`
   tables; RLS on, service-role only). Do not touch other apps' tables.
2. Telegram bot is @tuoisbot (username `tuoisbot` in
   `src/lib/zro-brand.ts` and links); set its webhook to `https://notcoin-reward-garden.lovable.app/api/public/zro/bot`
   (secret = sha256 of `nrg-webhook:` + bot token), menu button to the site.
3. Lovable secrets:
   - `NRG_SUPABASE_URL`, `NRG_SUPABASE_PUBLISHABLE_KEY`,
     `NRG_SUPABASE_SERVICE_ROLE_KEY`
   - `NRG_BOT_TOKEN`
   - `PAYOUT_WALLET_MNEMONIC` (separate payout wallet from Bo, funded;
     never commit it)
   - `TONCENTER_API_KEY` (optionally `TONAPI_KEY`)
   - `PAYOUT_RETRY_KEY` (payout-retry / offer / community endpoints)
   - `WITHDRAWALS_CHANNEL_ID`, `COMMUNITY_CHANNEL_ID` (optional; bot admin)
   - Optional AI fraud review: `AI_REVIEW_API_KEY` (+ URL/model)
4. Publish in Lovable, then verify health `GET /api/public/zro/bot`,
   /start, verification payment, one ad, one withdrawal.

Notes: AdsGram blocks + Monetag zone and the receiving `PAY_TO` wallet are
currently Bo's — change if Gram Garden should collect separately. Offer
window 2026-12-16 → 2026-12-23 (`OFFER_START`/`OFFER_END` in
`src/lib/nrg-economy.ts`).
