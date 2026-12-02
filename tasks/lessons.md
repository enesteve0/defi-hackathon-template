# Lessons

Patterns to avoid repeating. Add one after any correction or surprise.

- **Everything committed becomes public at submission.** The full history is pushed to the public fork and history is never rewritten. Private notes and source material live in `notes/`, which `.git/info/exclude` keeps out of git.
- **Fuji has three USDC tokens that do not mix.** The organizers' DEX sandbox uses its own test USDC (`0x4B0a…562a`), Aave v3 Fuji uses Circle's (`0x5425…Bc65`), LFJ has another. Pick one per flow and say which in the README.
- **`gh` in this folder targets the wrong repo by default.** With an `upstream` remote, `gh` picked the organizers' template, so a PR or issue would have landed on their public repo. Fixed with `gh repo set-default enesteve0/4vision-team1-defi-hackathon-2026`; check `gh repo view` after cloning anywhere else.
- **Name repos after the event's official name.** "avalanche-defi-hackathon-2026" was renamed to `4vision-team1-defi-hackathon-2026` to match the event page (`4visiontalks.com/etkinlikler/4vision-team1-hackathon`).
