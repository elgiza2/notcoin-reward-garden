# Roadmap

## nors update
- [x] Set withdrawal fee to 0.20; test exact payment amount and UI readback
- [x] Replace server imagery with four new rigs
- [x] Deliver square app icon and use the same mark as favicon
- [x] Rename app and Telegram bot display name/bio to nors; keep currency NOT
- [x] Activate /start on stable preview webhook; Telegram queue drained without reported errors
- [x] Verify and deliver Adsgram Reward URL
- [x] Add random opt-in reward offers using block 61913, existing tap condition and server receipt
- [ ] Verify a real completed/tapped Adsgram reward inside Telegram — requires player interaction and real inventory
- [ ] Publish updated app — requires publishing approval; bot opens production while webhook uses stable preview

## Existing external dependencies
- [ ] Verify wallet connection and real transaction on a wallet device — requires wallet-owner approval
- [ ] Enable real payouts — requires trusted balances, verified payments and a funded payout service
- [ ] Set Main Mini App in BotFather — requires bot-owner action

## Automatic balance and navigation
- [x] Automatically settle completed mining sessions and verify saved balance (500 NOT persisted and shown in wallet)
- [x] Preload navigation pages and reuse cached quotes; verified mobile navigation 104–133ms, desktop 132–158ms, no runtime errors

## Unified wallet and simpler home
- [x] Show one combined USD wallet balance with clear token breakdown and quick conversion presets
- [x] Simplify the home screen around mining, welcome gift and balance
- [x] Place a permanent Adsgram reward entry on every game page, including home and tasks
- [x] Verify conversion, balance readback, ad entry and mobile/desktop layouts
- [x] Remove the two requested phrases from bot welcome text without changing withdrawal rules

## Withdrawal opening date
- [x] Announce one fixed withdrawal opening date (Dec 3) with a live countdown on home, wallet and the withdrawal panel, plus bot welcome and channel posts

## iOS-style navigation animation
- [x] Add an iOS-like push transition between game pages (incoming screen slides in, active tab pops); verified 1 running animation per navigation, no overflow, no console errors

## Popup redesign
- [x] Fully redesign every pop-up (withdraw, quick swap, server purchase, random reward offer) through one shared sheet shell; verified all four open, close and read cleanly with no console errors

## Real coin icons
- [x] Replace the letter placeholders for NOT and GRAM with their real coin icons on home, missions, friends, wallet and both sheets; verified every icon loads and stays aligned
- [x] Show the real NOT coin as one large crisp emblem on the wallet page only, and remove NOT artwork from home, missions and friends; verified 88px emblem plus 42px row icon on wallet, no NOT artwork on the other three pages, no console errors
- [x] Admin panel at /101 (password, stats, add/delete tasks)
- [x] Ad-count missions (watch N ads)
