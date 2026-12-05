# Seans demo page: design rules

The page is a light product page with night surfaces inside it: off-white canvas, white cards, near-black text and buttons, and a dark live board (with a dark live card in the hero and a dark closing band) where the one amber accent means "protected". It has to be understood in two minutes by someone who has never seen it, on a laptop, a phone or a projector. These rules keep it that way. `pnpm check:design` checks the ones a script can check; the review list at the end covers the rest.

Values live in `src/app/globals.css` (`@theme` and `@layer components`). Components use the token names, never literal colours.

## Colour

Nine surface and text roles, one control edge, one accent.

| Role | Token | Use |
|---|---|---|
| Page | `ink` #f6f6f4 | Canvas and toggle wells; text on dark buttons |
| Board | `board` #ffffff | The status board, fields and the chosen segment |
| Card | `panel` #ffffff | Cards (`.panel`, `Card`) |
| Raised | `raise` #f0f0ed | Countdown tiles, hover on quiet buttons and links, highlighted digits |
| Divider | `rule` #e6e6e1 | Hairlines between rows and cells (decorative, no floor) |
| Edge | `edge` #d6d6d0 | Neutral note rule, gauge marks |
| Control edge | `control` #7d827d | Borders of things you operate |
| Text | `paper` #121614 | Body text, values and primary buttons |
| Secondary | `dim` #4d5550 | Explanations, labels |
| Captions | `faint` #636a65 | Units, row numbers, timestamps |
| Accent | `lamp` #b45309 | See below |

Measured (WCAG 2.2): `paper` 15.98 to 18.25:1, `dim` 6.74 to 7.69:1 and `faint` 4.87 to 5.56:1 on every surface; `control` 3.43 to 3.92:1; `lamp` 4.64 to 5.02:1 as text and 4.40:1 or more as a focus ring; `ink` on `paper` (primary button) 16.87:1. Text floor 4.5:1, control edges and graphics 3:1. `pnpm check:design --contrast` prints the table.

**Dark surfaces.** `.surface-dark` re-points the same tokens for the board, the hero's live card, the moving strip, the closing band and the footer (ink #0b0f0d, board #101513, panel #141a17, raise #1c2420, paper #ecebe4, dim #a9b1a9, faint #88938c, lamp #f5b942, control #6b7770), so components inside need no dark variants. Measured there: `paper` 13.28 to 16.14:1, `dim` 7.22 to 8.77:1, `faint` 4.99 to 6.06:1, `lamp` 9.00 to 10.93:1, `control` 3.40 to 4.13:1. These pairs are measured by hand; `pnpm check:design` checks the light pairs only.

**Amber means "protected", and it is the one primary action.** It marks the session word, the lamp, the live band and the pool dot on the gauge, a frozen reference, a pool outside the band, and a refusal (the protection doing its job). It also draws the focus ring and the selection; the section's one primary button is near-black (`paper`), so amber stays a state, not a call to action. Inside the demo flow (the board and sections 01 to 07) it never marks an error, a success, a link, a section number, a label or decoration; the introductory blocks around the flow also use it as decoration (the headline marker, the hero gradient, the scroll bar, the tile spotlight, the diagram beams and the closing dither). Nothing on the page is red or green, so price direction and outcomes are never colour alone.

## Type

- **Archivo** for everything people read, including the captions over values (`.eyebrow`: narrow, semibold, 12px, light tracking).
- **IBM Plex Mono** (`.num`) for figures, hashes, addresses and code names only, with tabular digits.
- **12px floor** for anything a person reads. Common steps: 12 (captions, units, addresses), 13 (notes), 14 (secondary), 15 to 16 (body, leads), 20 to 26 (figures), plus the section titles and the one oversized status word.
- **Capitals are typed in the source.** The page is `lang="tr"`, so CSS `uppercase` would turn the i of "Chainlink" into İ. English names inside Turkish text carry `lang="en"`.
- Numbers are formatted by hand, Turkish style (1,08362 and %0,30), so the server and the browser render the same text.

## Page

The page reads as a product page with the live proof inside it, in this order: a sticky top bar (mark, the seven section links, network); a hero (the claim, two actions, the facts behind it, and a live card that reads the same chain state as the board); why it is needed (one real weekend example beside the same hours with the band); how it works in three steps; the live board and sections 02 to 07; short answers (FAQ); a closing call; the footer.

- The hero's live card and the board never show a typed number: both read `useBoard()`.
- The FAQ only restates what the page shows elsewhere. A new claim belongs in a section with its evidence, not in an answer.
- The soft amber wash (`.hero-wash`) and the dot grid sit only behind the hero and the closing call.
- Under the hero a dark strip moves the stack and the hook's fixed rules across the page. It is decoration: hidden from screen readers, because the hero list and the sections say the same.
- "Neden gerekli" draws its two cases. The left drawing is at the real scale of the example (one band half-height is 75 ticks); the right one is a sketch and says so.

## Components and libraries

Shared components live in `src/components/ui.tsx`: `ButtonLink`, `Badge` and `Card` (variants through class-variance-authority, classes joined by `cn()` from clsx and tailwind-merge), `StatusNote`, `ExternalLink`, `Disclosure`, `Section`. The FAQ uses the Radix accordion (keyboard and screen-reader behaviour come with it). Six effects come from Magic UI (MIT), adapted in `src/components/magicui/`: `BorderBeam` on the hero's live card, `Marquee` for the moving strip, `BlurFade` for the entrance of the hero and of the sections around the demo flow, `AnimatedBeam` in the diagram under "Nasıl çalışır", `NumberTicker` in the stats row and `ScrollProgress` at the top of the page (all but `Marquee` need `motion`). The step and trust tiles are React Bits' `SpotlightCard` (MIT + Commons Clause, unchanged, in `src/components/reactbits/`); the hero gradient and the closing band's dither are Paper Shaders (`@paper-design/shaders-react`, Apache-2.0). Icons are Lucide: `lucide-react` in the new sections, seven inlined paths in `icons.tsx` for the outcome notes. Add a component here before styling one inline twice.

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

Inside the demo flow, motion appears only when it has a job: feedback on a control, or a value that really changed. The introductory blocks around the flow are the exception: they fade in once and their numbers count up once.

- Tokens: `--motion-fast` (120ms) with `--ease-standard` for hover, focus and colour; `--motion-slower` (520ms) with `--ease-emphasized` for the gauge dot moving to a new pool price.
- The board and sections 01 to 07 are on the page at first paint: no fade-up on load, no reveal on scroll. The FAQ opens and closes in 240ms and 160ms.
- The lamp pulses three times when it lights, then holds still. Nothing in the board or the demo flow loops.
- The decorative loops live outside the flow: the moving strip under the hero (it pauses on hover), the light on the live card's edge, the hero's slow gradient, the beams in the "Nasıl çalışır" diagram and the dither in the closing band. Under reduced motion the strip, the edge light and both shaders stop; the diagram's beams do not yet (known gap). The board and sections 01 to 07 have no entrance animation and no loop.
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
