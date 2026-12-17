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
- Payout pool/profit data is internal only (admin /101); users never see pool numbers. Withdrawals: no minimum, NO pool gate for anyone (Hamza 2026-12-16) — payout wallet balance only. Under 20 NOT auto-sends (incl. pre-existing pending, drained on wallet load / keyed payout-retry / bot health); 20 NOT or more (exactly 20 included) NEVER auto-sends — owner/admin review hold in /101 (Hamza 2026-12-17), owner notified on new 20+ requests, only explicit owner approve/send in /101 sends it. A consecutive second withdrawal within 24h of the previous one also goes to owner/admin review and never auto-sends, even under 20 NOT (Hamza 2026-12-18, after repeated 19 NOT splits). Three withdrawals of 18–<20 NOT within 24h freeze the account (earning + withdrawals stop, pending held, user notified by bot); only buying the verification character for exactly 2 GRAM (pay kind K, grants PIXEL) unfreezes it (Hamza 2026-12-18).
- English is the default language everywhere; Arabic/ru/fa only from explicit saved `nrg_lang`.
- Bot token secret is `NRG_BOT_TOKEN`; bot username is `micaxabot` (@micaxabot). Channels come from `WITHDRAWALS_CHANNEL_ID` / `COMMUNITY_CHANNEL_ID` secrets (bot must be admin); no channel is hardcoded.
- Secrets live in Lovable only, never in the repo. See README.md setup checklist.
