# DeFi Hackathon: task list

Private notes and the event analysis: `notes/` (local only, kept out of git by `.git/info/exclude`).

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
- [ ] Pick the idea and the product name
- [ ] Spike: the price feed and Fuji DEX contracts the idea depends on answer on Fuji
- [ ] Fresh Fuji-only deployer key in `.env`; test AVAX from the Builder Console faucet; sandbox tokens from the DEX ClaimFaucet

## D1, Thu Dec 3: contracts
- [ ] Foundry project in `contracts/` (`forge init --no-git`, OpenZeppelin)
- [ ] Core contracts, with a test for every function that moves funds, failure paths included
- [ ] Deploy and verify on Fuji; record in README 3.1 and `hackathon.json`
- [ ] Slither run; README 8.1 risk table started

## D2, Fri Dec 4: product
- [ ] Morning: pre-hackathon form (repo link = the fork)
- [ ] Frontend (Next.js, wagmi/viem) on Vercel, talking to the Fuji contracts
- [ ] Demo flow on chain; tx hashes in README 3.2 and `hackathon.json`
- [ ] README sections 1–16 filled; `hackathon.json` complete; mocks declared in README 13, `hackathon.json` and the UI
- [ ] Evening: feature freeze; demo video (2.5 minutes at most, public link)
- [ ] `git fetch --multiple upstream fork`; `git merge-base --is-ancestor fork/main main` (if the template moved, merge it; never force-push)

## D3, Sat Dec 5: Arkhaus İstanbul
- [ ] At the venue by 11:00
- [ ] Bug fixes and UI polish only
- [ ] Short answers to the jury's nine questions in README section 15
- [ ] 16:00: `node scripts/check-submission.mjs` passes
- [ ] Rename the fork to the product name; `git push fork main`; enable Actions on the fork; `links.repository` = fork URL
- [ ] Before 16:30: the owner submits on the dashboard (description, fork link, video, live demo, contract addresses)

## Review
To fill in after the event.
