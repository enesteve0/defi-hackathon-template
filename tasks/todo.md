# DeFi Hackathon: task list

Private knowledge base, sources, and event analysis: `notes/INDEX.md` (local only, kept out of git by `.git/info/exclude`).

Rules:
- Tick an item only with evidence (test output, tx hash, URL).
- Commit small and often. Never rewrite history or force-push.
- Every deploy goes into README section 3.1 and `hackathon.json` the same day.

Time zone: Istanbul (UTC+3). Kickoff Wed Dec 2, 19:00. Feature freeze Fri Dec 4, evening. Submissions close Sat Dec 5, 16:30.

Remotes: `origin` = private working repo, `fork` = public fork of the template (the repo the jury sees), `upstream` = the template.

## D0, Wed Dec 2: setup
- [x] Private working repo from the template, template history kept
- [x] Empty public fork `enesteve0/defi-hackathon-template`, linked as remote `fork`
- [x] Participant notice removed from the README
- [x] Local hackathon knowledge base organized under `notes/INDEX.md`
- [x] Private 4Vision team page link received (stored locally in git-excluded `notes/`, never committed)
- [x] Choose Seans as the working product for Trading & Liquidity
- [x] Check the Chainlink EUR/USD feed and verify Seans swap and liquidity paths on the organizers' Fuji DEX in a local fork
- [x] Fresh Fuji-only deployer key in `.env`; test AVAX from the Builder Console faucet; sandbox tokens from the DEX ClaimFaucet (test USDC and EURC came from Circle's faucet)

## D1, Thu Dec 3: contracts
- [x] Foundry project in `contracts/` (`forge init --no-git`, OpenZeppelin) (the only dependency is the Uniswap v4-periphery submodule)
- [x] Core contracts, with a test for every function that moves funds, failure paths included
- [x] Deploy and verify on Fuji; record in README 3.1 and `hackathon.json`
- [x] Slither run; README 8.1 risk table started

## D2, Fri Dec 4: product
- [x] Before 13:00: save the pre-hackathon form on the 4Vision team page
- [x] Frontend (Next.js, wagmi/viem) on Vercel, talking to the Fuji contracts (hosted on GitHub Pages instead)
- [x] Demo flow on chain; tx hashes in README 3.2 and `hackathon.json`
- [x] README sections 1–16 filled; `hackathon.json` complete; mocks declared in README 13, `hackathon.json` and the UI
- [ ] Evening: feature freeze; demo video (2.5 minutes at most, public link; optionally use organizers' `.pptx`/`.pdf` deck template for opening slides before the live demo)
- [ ] `git fetch --multiple upstream fork`; `git merge-base --is-ancestor fork/master master` (if `upstream/main` moved, merge it; never force-push)

## D3, Sat Dec 5: Arkhaus İstanbul
- [ ] At the venue by 11:00
- [ ] Bug fixes and UI polish only
- [x] Short answers to the jury's nine questions in README section 15
- [ ] 16:00: `node scripts/check-submission.mjs` passes
- [ ] Rename the fork to the product name; `git push fork master`; enable Actions on the fork; `links.repository` = fork URL
- [ ] Before 16:30: the owner submits on the dashboard (description, fork link, video, live demo, contract addresses)

## Build milestones (Fri Dec 4 evening → Sat Dec 5 16:30)
- [x] M0 Setup: Foundry 1.10.1, Slither, pinned `v4-periphery` submodule, Fuji-only deployer wallet (key in `.env` only)
- [x] M1 Hook and tests: `forge test` 77 passed (50 unit, 13 fork at Fuji block 62,099,874, 4 feed-replay, 1 deploy-script rehearsal, 4 against the deployed hook at block 62,109,902, 5 on a fork of Avalanche mainnet at block 102,239,798)
- [x] M2 Review gate: independent review returned no critical or high finding; its fixes are in commits 2ef42ba and ea2dd54; Slither 0.11.6 reports 16 results in five detector classes, triaged in README 8.1
- [x] M3 Live on Fuji: hook `0x45c0…60C0` deployed and verified; pool, liquidity, an open-session swap, `freeze` at the close, and four demo transactions inside the closure, all in README 3.2 and `hackathon.json`
- [x] M4 Demo site live on GitHub Pages: state card from the hook, refusal preview through the quoter (checked live at 01:02), receipts
- [x] M5 README sections 1–16 and `hackathon.json` complete; online checker fails only on the video link
- [ ] M6 Video link added; `node scripts/check-submission.mjs` exits 0
- [ ] M7 Owner pushes the fork and submits on the team page

## UI polish pass (Sat Dec 5)
Owner's call: keep the night-session board and refine it; commit, push and publish each verified stage. Rollback target for the live site: `seans-demo` commit `d98287e` (built from `09ecaf6`). Each stage passes `pnpm lint`, `pnpm test` and `pnpm build`, a 1440 / 390 / 720 px screenshot check with no sideways scroll, and a live check after publishing.
- [x] Stage 0: baseline screenshots of the live site; the author's design notes copied into the local notes (not committed): 115 text files, indexed in the local notes
- [x] Stage 1: plain fixes: contrast floors, control borders, input focus, pointer cursor, 12px text floor, one amber button per section, outcome notes (refused, error, ok), loading labels, a preview that never outlives its inputs (6ab7318, 062c333; live as site 70c58b1). Also fixed: a network error during the largest-amount search replaced a real OutsideBand refusal
- [x] Stage 2: clarity: skip link, status heading, new-tab hints, developer names behind "Teknik ayrıntı", Turkish labels, copy sweep, link preview text (e57705c)
- [x] Stage 3: look, each change its own commit: sans labels (a98b221), calmer motion (0ba6017), amber only where it means "protected" (508de12); keyboard and state fixes from the QA pass (de70155); RPC fallback after a 429 from the public endpoint (5337a2e). Live as site 0242f21: video-ready
- [x] Stage 4: `app/DESIGN.md` and `pnpm check:design` with zero findings, proved to fail on each rule (1bf989e, 8dcba3b). The rename of arbitrary text sizes to named steps is left for after the event: no visual change, and the live page stays as verified
- [x] Stage 5: screenshots retaken from the live page; README, AI line and `hackathon.json` updated by the README session (4833ddd); `node scripts/check-submission.mjs` passes everything but the video link. External checklist reviews (Interfaces by Rauno, gstack design review) not run; the QA session's 69-check pass covered keyboard, six widths and RPC cuts

## Review
To fill in after the event.

### UI polish pass (Sat Dec 5)
- Verified each stage: `pnpm lint`, 26/26 tests, `pnpm build`, `pnpm check:design` (24 contrast pairs at or above their floor), no sideways scroll at 1440, 390 and 720 px, zero console errors; the qa/ suites passed 14/14, 8/8 and 10/10 on the local build before each publish, and the QA session passed 69/69 on de70155 and 14/14 on the RPC fallback against the real endpoints.
- Two-minute path: the board answers "is it protected" at 400 px on a laptop (was 396) and 577 px on a phone (was 625).
- Not verified in a browser: the connected-wallet states (build-checked; the QA session ran them on a local fork).
- Lesson: our own Playwright runs got this IP rate-limited by the public Fuji RPC (HTTP 429). One runner on the real RPC per publish; heavier checks against a fork or a fallback endpoint.
