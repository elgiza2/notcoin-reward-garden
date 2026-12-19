<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- FIGGO Mine: figure collection game, fundamentally different from Bo (Hamza 2026-12-16 «فيه تشابه كبير»): boxes pay NOT coins only, NEVER figures (Hamza 2026-12-16: free figures = perpetual mining liability; figures GRAM-only, free BUBBLE starter once; old box-dropped figures stay owned), duplicates merge 3->1 next tier, complete sets multiply mining (+20/+50/+100%), collection mines NOT (Notcoin jetton, Hamza 2026-12-16; amounts ~x3000 vs old GRAM, NOT~$0.00023; auto-withdraw = TEP-74 jetton transfer from payout wallet, needs NOT balance + ~0.06 native TON gas). Bottom nav 5 tabs (Hamza 2026-12-16): Figures(home: collection + BUY FIGURES shop only, figures bought with GRAM only (NOT withdrawal-only), free BUBBLE once)/Tasks(sponsored+quests only)/Boxes(blind+lucky boxes+spin+streak)/Friends(referral+offer+14-day contests)/Wallet; /contests redirect /friends, /earn redirect /tasks, /spin redirect /boxes, /sets redirect /. Luck (recalculated 2026-12-16, see ECONOMICS.md): box EV 0.438, spin EV 0.477, lucky EV 0.645 NOT, streak 3/week, milestones 100=5 + 1000=50 NOT; task 0.5, invite 1 NOT; referral offer 5/12/35/80. all ad-gated features share creditAd() pace/click gate; stored nrg_payments kinds W/L/D, deterministic daily memos (tasks + referral added Dec 16, reward on join, glossy 3D icons in src/assets/icons/). No contests, no referral offer, no activation fee, no withdrawal fee. Collection stored in nrg_payments kind P (GRAM purchase) / M (merge) / legacy B tier rows (old box drops); new boxes are kind B ref=not paying NOT, no new tables. FIGGO street-poster design, art in src/assets/figures/.
- Tables are `nrg_*` in Supabase Apps 1 (`nrg-schema.sql`); server reads `NRG_SUPABASE_*` env first. RLS on, service-role only; never trust client-sent user id (Telegram initData auth).
- Payout pool/profit data is internal only (admin /101); users never see pool numbers. Withdrawals: no minimum to request, max 2 per user per rolling 24h counting paid+pending+processing (Hamza 2026-12-19; third blocked at creation with no debit, pre-existing third+ held for owner review, rejected rows do not count). EMERGENCY drain protection (2026-12-19, supersedes the 2026-12-16 no-pool-gate rule for AUTOMATIC sends): under-20 NOT auto-sends only inside rolling-24h caps — global 100 / per-account 20 / per-wallet 20 NOT, pool available (after reserving pending) >= 0, payout wallet stays >= 50 NOT reserve, amount >= 0.1 NOT, no fraud/ambiguous hold, no freeze, not a consecutive second request within 24h; 20+ NEVER auto-sends. Everything else is held for owner/admin review in /101; only explicit owner approve/send there bypasses caps/pool/reserve (never the freeze). Env kill-switches FIGGO_GLOBAL_DAILY_CAP_NOT / FIGGO_ACCOUNT_DAILY_CAP_NOT / FIGGO_WALLET_DAILY_CAP_NOT / FIGGO_PAYOUT_RESERVE_NOT (0 cap = no auto-sends). Two 18–<20 withdrawals in 24h, or 3+ sub-20 summing >= 20, or 5+ requests in 24h freeze the account until the 2 GRAM verification character (kind K) is bought. Ambiguous/stuck broadcasts park for owner on-chain verification — never auto-resend (double-pay). Ads: clicked is client-reported, server bounds are 1 credit/20s bucket, 30/hour, 100/day. Invite reward pays only on invitee verification, never on bot join. Owner rights are tg_id only (never username). `figgo-security-hardening.sql` (root) is the reviewed, NOT-yet-applied DB hardening; server works without it.
- English is the default language everywhere; Arabic/ru/fa only from explicit saved `nrg_lang`.
- Bot token secret is `NRG_BOT_TOKEN`; bot username is `micaxabot` (@micaxabot). Channels come from `WITHDRAWALS_CHANNEL_ID` / `COMMUNITY_CHANNEL_ID` secrets (bot must be admin); no channel is hardcoded.
- Secrets live in Lovable only, never in the repo. See README.md setup checklist.
- Figure Skin Drop (2026-12-19): weekly exclusive COSMETIC figure skin, exactly 1.75 GRAM wallet payment (pay kind G, ref=week key e.g. 2026w51, current/previous week only), entitlement in nrg_figure_skins (`figgo-figure-skin.sql`, apply before publish/announce; loadFigureSkins self-heals grants). NO mining yield/NOT from skins. Announcement (community @adeyiio + broadcast all users, deduped claim-first) AUTO-FIRES on bot/health GET /api/public/zro/bot with no key (Hamza 2026-12-19, like Bo/Chery; throttled, sends nothing until SQL applied) after publish+SQL, reported as figureSkinAnnouncement — hit until done:true; keyed POST /api/public/offer/skin-announce (x-retry-key PAYOUT_RETRY_KEY or sha256 fallback) remains manual drive only; publish branch is main (only branch).
- Referral contest (2026-12-19): ONE 100 GRAM (native, not NOT) contest, 48h window starting only at keyed activation POST /api/public/offer/referral-contest (action=activate; repeat to done) after publish + `figgo-referral-contest.sql` (root, idempotent, nrg_referral_contests/winners). Counted referral = new invitee in window via ref link + paid 0.05 GRAM verification (kind V) in window + active in window (clicked ad or in-app earning activity); anti-fraud excludes self/loop/shared-wallet/referrer-wallet/unverified-referrer/owner. Top score wins all, tie splits equally nano-exact, score 0 = no winner. OWNER-FUNDED liability: never NOT pool, never auto-pay; winners freeze pending_owner_approval, owner approves in /101, funds shared payout wallet, pays each winner explicitly (pay refuses underfunded amount+0.05 reserve). Result announcement action=result only after all paid (or approved no-winner), deduped community @adeyiio + broadcast, bold button, no emoji/raw links. Clean leaderboard on Friends, no extra cards/boxes.
