# Lessons

Patterns to avoid repeating. Add one after any correction or surprise.

- **Everything committed becomes public at submission.** The full history is pushed to the public fork and history is never rewritten. Private notes and source material live in `notes/`, which `.git/info/exclude` keeps out of git.
- **Fuji has three USDC tokens that do not mix.** The organizers' DEX sandbox uses its own test USDC (`0x4B0a…562a`), Aave v3 Fuji uses Circle's (`0x5425…Bc65`), LFJ has another. Pick one per flow and say which in the README.
