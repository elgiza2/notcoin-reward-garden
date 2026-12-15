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
- FIGGO Mine: blind-box figure collection game, fundamentally different from Bo (Hamza 2026-12-16 «فيه تشابه كبير»): free daily box + ad boxes pull random figures by rarity (BOX_WEIGHTS), duplicates merge 3->1 next tier, complete sets multiply mining (+20/+50/+100%), collection mines GRAM. Nav Figures/Boxes/Tasks/Friends/Luck(/spin)/Sets/Wallet. Luck (Dec 16): spin wheel free daily + ad spins (EV 0.000345 GRAM), lucky ad boxes (small GRAM or low-tier figure), 7-day daily streak, ad milestones 100=0.005 + 1000=0.3; all ad-gated features share creditAd() pace/click gate; stored nrg_payments kinds W/L/D, deterministic daily memos (tasks + referral added Dec 16, reward on join, glossy 3D icons in src/assets/icons/). No contests, no referral offer, no activation fee, no withdrawal fee. Collection stored in nrg_payments kind B (box drop) / M (merge), no new tables. FIGGO street-poster design, art in src/assets/figures/.
- Tables are `nrg_*` in Supabase Apps 1 (`nrg-schema.sql`); server reads `NRG_SUPABASE_*` env first. RLS on, service-role only; never trust client-sent user id (Telegram initData auth).
- Payout pool/profit data is internal only (admin /101); users never see pool numbers. Withdrawals: no minimum, automatic after anti-scam review, owner bypasses pool.
- English is the default language everywhere; Arabic/ru/fa only from explicit saved `nrg_lang`.
- Bot token secret is `NRG_BOT_TOKEN`; bot username is `tuoisbot` (@tuoisbot). Channels come from `WITHDRAWALS_CHANNEL_ID` / `COMMUNITY_CHANNEL_ID` secrets (bot must be admin); no channel is hardcoded.
- Secrets live in Lovable only, never in the repo. See README.md setup checklist.
