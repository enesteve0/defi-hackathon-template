# Seans demo page: design rules

The page is a night-session exchange board: dark surfaces, warm paper text, figures set like a mechanical board, and one amber lamp. It has to be understood in two minutes by someone who has never seen it, on a laptop, a phone or a projector. These rules keep it that way. `pnpm check:design` checks the ones a script can check; the review list at the end covers the rest.

Values live in `src/app/globals.css` (`@theme` and `@layer components`). Components use the token names, never literal colours.

## Colour

Nine surface and text roles, one control edge, one accent.

| Role | Token | Use |
|---|---|---|
| Page | `ink` #090c0b | Canvas, field and toggle wells |
| Board | `board` #0e1311 | The status board and its cells |
| Card | `panel` #121816 | Cards (`.panel`) |
| Raised | `raise` #19211e | Selected segment, hover on quiet buttons, highlighted digits |
| Divider | `rule` #222b27 | Hairlines between rows and cells (decorative, no floor) |
| Edge | `edge` #37443e | Neutral note rule, gauge marks |
| Control edge | `control` #626e67 | Borders of things you operate |
| Text | `paper` #e9e5d9 | Body text and values |
| Secondary | `dim` #a3aba3 | Explanations, labels |
| Captions | `faint` #808b84 | Units, row numbers, timestamps |
| Accent | `lamp` #f2b441 | See below |

Measured (WCAG 2.2): `paper` 13.05 to 15.60:1, `dim` 6.97 to 8.34:1 and `faint` 4.65 to 5.56:1 on every surface; `control` 3.09 to 3.69:1; `lamp` 9.74 to 10.65:1 as text and 8.91:1 or more as a focus ring; `ink` on `lamp` 10.65:1. Text floor 4.5:1, control edges and graphics 3:1. `pnpm check:design --contrast` prints the table.

**Amber means "protected", and it is the one primary action.** It marks the session word, the lamp, the live band and the pool dot on the gauge, a frozen reference, a pool outside the band, and a refusal (the protection doing its job). It also fills the section's one primary button and draws the focus ring. It never marks an error, a success, a link, a section number, a label or decoration. Nothing on the page is red or green, so price direction and outcomes are never colour alone.

## Type

- **Archivo** for everything people read, including the captions over values (`.eyebrow`: narrow, semibold, 12px, light tracking).
- **Martian Mono** (`.num`) for figures, hashes, addresses and code names only, with tabular digits.
- **12px floor** for anything a person reads. Common steps: 12 (captions, units, addresses), 13 (notes), 14 (secondary), 15 to 16 (body, leads), 20 to 26 (figures), plus the section titles and the one oversized status word.
- **Capitals are typed in the source.** The page is `lang="tr"`, so CSS `uppercase` would turn the i of "Chainlink" into İ. English names inside Turkish text carry `lang="en"`.
- Numbers are formatted by hand, Turkish style (1,08362 and %0,30), so the server and the browser render the same text.

## Layout

- One container (1180px), one rhythm: every section after the board is a rail (number, title, lead) beside its content.
- **One level of cards.** Cards are `.panel` or the board; a card never contains another boxed card. Grids of values use `.cells` (hairlines, no boxes), and outcome notes are a rule beside text, not a box.
- `.hatch` (dashed, striped) means "not there yet" and only that.

## Actions

- **One amber primary per section.** In "Kırmayı dene" it is "Önizle". In "Gerçek takas ve likidite çekme" it is "%10 çekimi önizle" while no wallet is connected (the one thing a visitor can do there without one), and the swap once a wallet is connected ("Fuji'ye geç" while the wallet is on another network).
- Every other action is `.btn-quiet` (outlined in `control`), and `.btn-sm` for inline actions such as "Bu tutarı önizle" or "Bağlantıyı kes".
- Chips (`.chip`) are amount presets only, never actions.
- **A busy button says what it is doing and keeps the focus**: "Önizleniyor…", "Bağlanıyor…", "Ağ değiştiriliyor…", "Çekim deneniyor…". While it works it is `aria-disabled` with a guard in the handler, not `disabled`, so the keyboard focus stays on it. `disabled` is only for "cannot be used now" (no amount, no client).

## States

- **Outcome notes** (`StatusNote` in `src/components/ui.tsx`): an icon and a sentence beside a rule, plus a word for screen readers. Refused: shield, amber rule. Error: alert circle, dashed rule, paper text. OK: check circle, paper rule. Info: info circle, neutral rule. The tone is never colour alone.
- **Errors say what failed and what to do next**, and say when something is not a refusal ("Bu bir ret değildir; birazdan yeniden deneyin.").
- **A code goes after the sentence**: "Kanca bu takası reddetti." then `OutsideBand`.
- **Missing is not zero.** A value that is not read yet shows "Okunuyor…" or "—", never 0, and nothing is called a reference candidate unless the chain says so.
- **A result belongs to its inputs.** A preview is shown only while the form still holds the direction and amount it answered; change either and it clears.
- A network error while searching for the largest passing amount keeps the refusal on screen and says the search stopped.

## Motion

Motion appears only when it has a job: feedback on a control, or a value that really changed.

- Tokens: `--motion-fast` (120ms) with `--ease-standard` for hover, focus and colour; `--motion-slower` (520ms) with `--ease-emphasized` for the gauge dot moving to a new pool price.
- Content is on the page at first paint: no fade-up on load, no reveal on scroll.
- The lamp pulses three times when it lights, then holds still. Nothing loops forever.
- Anything the keyboard triggers is instant (the skip link does not slide).
- `prefers-reduced-motion` stops the pulse, the dot's travel and smooth scrolling.
- Never `transition-all`; name the property.

## Words

- Turkish first. Sentences use the "siz" voice; buttons are short verbs ("Önizle", "Takas et", "Fuji'ye geç").
- Technical terms stay in English and are not translated: function, contract and error names (`status()`, `StateView.getSlot0`, V4Quoter, `findRound()`, `freeze()`, `OutsideBand`, `sqrtPriceX96`) and settled words such as DEPLOY. The Turkish around a term says what it means.
- Outcome before mechanism: long technical asides (eth_call, WrappedError, UnexpectedRevertBytes, Permit2) sit in a closed "Teknik ayrıntı" disclosure next to where they matter.
- No em or en dashes in prose, no exclamation marks, no filler adjectives. Measured figures come from the chain, from the rehearsal file built from chain data, or from the deployment configuration; the few fixed facts in the text (the feed's deviation threshold, its 24-hour heartbeat, the weekly calendar) are properties of the feed and the hook, not measurements.
- The labels quoted in the README's demo walkthrough and the section anchors (`durum`, `kirmayi-dene`, `cuzdan`, `makbuzlar`, `izinler`, `prova`, `sinirlar`) do not change without changing the README too.

## Accessibility

- A visible focus ring on every control: 2px amber, offset 3px, including the amount field.
- "İçeriğe geç" is the first stop for the keyboard and moves the focus into `main`.
- The session state is the board's heading ("Seans durumu: KORUMALI" to a screen reader).
- Links that open a new tab say so to a screen reader; icons are `aria-hidden` and sit beside words.
- Results are announced from `aria-live` regions, marked `aria-busy` while they work. The countdown is a `role="timer"` with a spoken value; the gauge is a `role="img"` with a spoken summary.
- Targets are at least 24px, or spaced as WCAG 2.5.8 allows (the section links); primary buttons are about 48px tall for touch.
- No sideways scroll at 390px or at 720px (a stand-in for 200% zoom).

## What `pnpm check:design` checks

Raw colours in components (one allowed literal: `themeColor` in `layout.tsx`), text below 12px, CSS uppercase, `transition-all` and arbitrary durations, glyphs and emoji in place of icons, em or en dashes in prose, `!` overrides (in Tailwind v4 utilities already beat component classes), and every colour pair above at its floor. A pair it cannot resolve fails.

## Review before publishing

1. `pnpm lint`, `pnpm test`, `pnpm check:design`, `pnpm build`.
2. Screenshots at 1440, 390 and 720px: no sideways scroll, nothing cut off, each section has one clear primary.
3. The two-minute path: what it is, whether it is protected, "0,5" passes, "2" is refused with the reason and the largest passing size, "%10 çekimi önizle" passes, receipts open on the explorer.
4. Tab from the top: skip link first, a ring on every stop, focus stays put while a button works.
5. Amber appears only where something is protected or is the section's primary.
6. Every claim is true for the build that is live.
