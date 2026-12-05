# Lessons

Patterns to avoid repeating. Add one after any correction or surprise.

- **Everything committed becomes public at submission.** The full history is pushed to the public fork and history is never rewritten. Private notes and source material live in `notes/`, which `.git/info/exclude` keeps out of git.
- **Fuji has three USDC tokens that do not mix.** The organizers' DEX sandbox uses its own test USDC (`0x4B0a…562a`), Aave v3 Fuji uses Circle's (`0x5425…Bc65`), LFJ has another. Pick one per flow and say which in the README.
- **`gh` in this folder targets the wrong repo by default.** With an `upstream` remote, `gh` picked the organizers' template, so a PR or issue would have landed on their public repo. Fixed with `gh repo set-default enesteve0/4vision-team1-defi-hackathon-2026`; check `gh repo view` after cloning anywhere else.
- **Name repos after the event's official name.** "avalanche-defi-hackathon-2026" was renamed to `4vision-team1-defi-hackathon-2026` to match the event page (`4visiontalks.com/etkinlikler/4vision-team1-hackathon`).
- **A plan approval is not a go signal to build.** The owner picks the idea. Agents propose options with trade-offs and wait for an explicit pick before installing tools, scaffolding or deploying anything.
- **Hand the owner their next action before a turn ends.** A setup step finished at 21:36 without the wallet address being passed on, and the build idled until 23:09. End every step that needs the owner with the exact thing they must do.
- **Foundry 1.10 runs tests with `isolate = true`.** Each top-level call in a test is its own transaction, so transient storage does not survive between two calls. Drive both hook callbacks from one call, as the PoolManager does.
- **Check that hosting is usable before planning on it.** The Vercel account had deployments paused on quota; the static site went to GitHub Pages instead.
- **Another project's design "resources" means the research behind it.** Asked to bring the design thinking of the owner's earlier work to this page, the first pass read that project's shipped code; the owner meant the notes the design was built from. Start from those research notes. Only written principles were carried over: no code, styles or assets were copied (README section 4).
- **Browser test runs count against the public RPC.** Several sessions running Playwright suites from one machine got its IP rate-limited by `api.avax-test.network` (HTTP 429, shown in the page as CORS errors). One session runs checks on the real RPC per publish; heavier runs go to a fork or a fallback endpoint, and the page has public fallbacks for the same reason.
- **Keep technical terms in English in Turkish copy.** A copy pass translated DEPLOY, `status()`, `StateView.getSlot0` and "V4Quoter çağrısı" into plain Turkish; the owner prefers the English terms, with the Turkish around them explaining. Translate the sentence, not the term.
- **Report to the owner in a few plain lines.** Long summaries with headings, tables and commit hashes were hard to read. Lead with what matters most, then what is done, what is left and what is needed from the owner; keep the detail in the files.
