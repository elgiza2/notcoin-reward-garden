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
- Gram Garden: same mechanics as Bo (hidden-ore-rivalry), FIGGO street-poster design (loud flat flood colours, giant white italic words, chunky vinyl figures on black bases; figures ARE the mining tiers: BUBBLE/KAI/VOLT/PIXEL/RIN/ORBIT/ONI/DRIP + ONI X/DRIP GOLD, art in src/assets/figures/). Economy constants live in `src/lib/nrg-economy.ts` (verification 0.05 GRAM, task/referral 0.001, ad milestone 1000 clicked = 0.3, server tiers s0-s9, contests, 7-day referral offer tiers 10/20/50/100 = 0.10/0.25/0.6/1.5 no stacking).
- Tables are `nrg_*` in Supabase Apps 1 (`nrg-schema.sql`); server reads `NRG_SUPABASE_*` env first. RLS on, service-role only; never trust client-sent user id (Telegram initData auth).
- Payout pool/profit data is internal only (admin /101); users never see pool numbers. Withdrawals: no minimum, automatic after anti-scam review, owner bypasses pool.
- English is the default language everywhere; Arabic/ru/fa only from explicit saved `nrg_lang`.
- Bot token secret is `NRG_BOT_TOKEN`; bot username is `tuoisbot` (@tuoisbot). Channels come from `WITHDRAWALS_CHANNEL_ID` / `COMMUNITY_CHANNEL_ID` secrets (bot must be admin); no channel is hardcoded.
- Secrets live in Lovable only, never in the repo. See README.md setup checklist.
