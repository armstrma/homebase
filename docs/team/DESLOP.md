# Homebase de-slop review (De-slopper)

Newest round at top.

## Slop Checklist (researched 2026-12-30)

Built from sources published or updated in 2025–2026, read in full rather than from search snippets, plus X posts. Each check is one pass/fail line: what to grep in `/workspace/homebase/app/src` or what to look for on screen. A single hit is a prompt to look, not proof of slop. Several sources say to judge combinations of tells, not single hits ([Strict](https://strictthemes.com/guides/ai-slop-ui-tells/), [avoid-ai-design catalog](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)).

**What the research changed about how to review:**
- **Sameness is the top complaint, and untouched defaults are its top cause.** In a study of 3.2M Reddit posts, "all looks the same" and "screams AI" were the most common complaints. The top specific tells were the default shadcn/Tailwind kit, purple/violet, and gradients. Glassmorphism, bento grids and mesh/aurora backgrounds ranked near the bottom or were rejected ([vibecoded-design-tells](https://github.com/JCarterJohnson/vibecoded-design-tells/blob/main/unslop-ai-ui/DATA_AND_GRAPHS.md)).
- **Banning one default tends to produce the next one.** Anthropic's `frontend-design` skill was rewritten in September 2026. It no longer warns about purple and instead lists five looks that AI design keeps landing on. The first is "a warm cream background (near #F4F1EA) with a high-contrast serif display and a terracotta or warm-clay accent". Others are near-black with acid green, broadsheet hairlines, the SaaS card kit, and template chrome: ALL-CAPS eyebrows, `A · B · C` meta strings, `WORD — fragment` labels, and `→` on links ([frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), [ondelva on the rewrite](https://ondelva.com/blog/2026/10/claude-design-skills-frontend-design-impeccable-taste-2026), [Kirupa, 15 pages compared](https://www.kirupa.com/ai_fundamentals/why_ai_made_interfaces_look_alike.htm)). A list of bans "changes which default you get, and you still get a default" ([Roberto Ferraro, Dec 26 2026](https://www.robertoferraro.net/coding/ai-slop-in-ui)).
- **The em dash is a weak signal.** Ellora (Nov 14 2026) found em dashes in 43.8% of real samples by known writers and 6.9% of AI imitations. Graphite (Sep 16 2026) found Claude Opus 5 uses them at about the human rate, and GPT-6 Astra and Gemini much less. The tells that held up were sentence shapes, such as the "not X, it's Y" slogan turn ([Ellora](https://getellora.com/research/which-ai-tells-actually-tell/), [Graphite](https://graphite.io/research/ai-tells)).
- **Craft failures are common in vibe-coded apps.** In a study of 90 agent-built sites, none was fully accessible, and contrast was the most common failure, followed by labeling, semantics and keyboard ([arXiv 2611.29822](https://arxiv.org/abs/2611.29822)). Hover, focus, active and disabled states "are frequently missing" ([OverlayQA](https://overlayqa.com/blog/vibe-coding-problems/)). Generated apps are built for the happy path, so empty, loading and error states get skipped ([Vibe Coder Blog](https://blog.vibecoder.me/empty-states-loading-states-error-states)).

### Visual
- [ ] **V1. No gradients.** Grep `gradient`. Any `linear-gradient`, `radial-gradient`, gradient text (`background-clip: text`) or gradient class fails. [Strict](https://strictthemes.com/guides/ai-slop-ui-tells/)
- [ ] **V2. No purple, indigo or violet.** Grep `indigo|violet|purple|#6366f1|#4f46e5|#8b5cf6|#7c3aed`. Any hit fails. [Reddit ranking](https://github.com/JCarterJohnson/vibecoded-design-tells/blob/main/unslop-ai-ui/DATA_AND_GRAPHS.md)
- [ ] **V3. Every color is a House Style token.** List the distinct hex/rgb values in CSS and TSX. Any value not in the palette table fails, including one-off greys and Tailwind slate/zinc (`#64748b`, `#71717a`, `#e2e8f0`). [Strict](https://strictthemes.com/guides/ai-slop-ui-tells/), [shadcn trap](https://freedesignmd.com/blog/shadcn-looks-generic)
- [ ] **V4. No second-order default.** No serif display face, no terracotta/clay accent (near `#D97757`, `#C2703E`), no near-black page with an acid-green accent, and no broadsheet styling (zero radius plus hairlines plus monospace labels). [frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)
- [ ] **V5. No emoji used as icons or decoration** in JSX, labels, headings, buttons or empty states. [Strict](https://strictthemes.com/guides/ai-slop-ui-tells/)
- [ ] **V6. No cards inside cards.** On screen, no bordered or shadowed box sits inside another bordered or shadowed box. Lists use dividers. [Strict](https://strictthemes.com/guides/ai-slop-ui-tells/)
- [ ] **V7. No identical card kit.** Not every group is wrapped in the same rounded, shadowed card. Radius is 6px (4px for tags), and no `rounded-2xl`, 16px+ radius or `border-radius: 999` appears on buttons, badges or cards. [frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), [catalog K2](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **V8. Shadows only on floating layers** (menus, dialogs), and never colored. Grep `box-shadow`: each value must be the one dialog shadow or `none`. [Strict](https://strictthemes.com/guides/ai-slop-ui-tells/), [Ferraro](https://www.robertoferraro.net/coding/ai-slop-in-ui)
- [ ] **V9. No glass.** Grep `backdrop-filter|backdrop-blur`. Any hit on a card or panel fails. (Low-ranked on Reddit, but still decoration with no job here.) [catalog K3](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **V10. No colored edge stripes.** No row or card has a 3–4px colored `border-left` or `border-top` used as decoration. [catalog K4, citing Krebs](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **V11. No row of stat/KPI cards** ("Total tasks 12", "Completion 87%") and no decorative charts. [catalog A5](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md), [InterfaceKit](https://blog.interfacekit.io/why-ai-generated-websites-all-look-the-same)
- [ ] **V12. At most one status marker per row, and only for an exception** (overdue, due soon). Normal states ("Open", "Scheduled") are plain text or nothing. No row carries two or more pills. [Ferraro](https://www.robertoferraro.net/coding/ai-slop-in-ui), [catalog K12](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **V13. No template chrome.** No tracked ALL-CAPS eyebrow labels above headings, no `WORD — fragment` labels, no `→` appended to links or buttons, and no monospace for decoration. [frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)
- [ ] **V14. No decorative numbering** (01 / 02 / 03) on things that are not a sequence. [frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)
- [ ] **V15. Content is left-aligned.** No centered hero, centered list text or centered empty-state block. [Strict](https://strictthemes.com/guides/ai-slop-ui-tells/)
- [ ] **V16. Type and spacing stay on scale.** Every `font-size` is 12, 14, 16, 18 or 24px, and every padding, margin and gap is 0, 4, 8, 12, 16, 24, 32, 48 or 64px. Weights are 400 or 600 only. [Refactoring UI summary](https://github.com/s0xDk/refactoring-ui-skill/blob/master/SKILL.md), [OverlayQA spacing drift](https://overlayqa.com/blog/vibe-coding-problems/)
- [ ] **V17. Text contrast is at least 4.5:1** for body and secondary text, including placeholders and meta lines. [Strict](https://strictthemes.com/guides/ai-slop-ui-tells/), [arXiv 2611.29822](https://arxiv.org/abs/2611.29822)
- [ ] **V18. One solid primary button per view.** Other actions are outline, text or menu items. A destructive action is not a big red button unless it is the confirm step. [Ferraro](https://www.robertoferraro.net/coding/ai-slop-in-ui), [Refactoring UI summary](https://github.com/s0xDk/refactoring-ui-skill/blob/master/SKILL.md)
- [ ] **V19. Icons are few and consistent.** One inline SVG set, 16 or 20px, only where faster to recognize than a word. No icon on every heading or nav item, and no icon in a tinted rounded square. [catalog K6](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)

### Copy
- [ ] **C1. No marketing words.** Grep `effortless|seamless|supercharge|unlock|elevate|empower|streamline|delve|all-in-one|game-changer|cutting-edge|revolutioni|delight`. Any hit in UI text fails. [Squareblack](https://squareblack.com/slop-typography.html), [catalog CP1](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **C2. No slogan shapes.** No "Not X. Y." or "It's not a…, it's a…" lines, and no three-adjective taglines ("Simple, smart, fast"). These shapes held up as tells better than single words did. [Ellora](https://getellora.com/research/which-ai-tells-actually-tell/), [catalog CP4, CP7](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **C3. No exclamation marks in UI strings.** [House Style voice; supported by the plain-tone guidance in frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)
- [ ] **C4. Em dashes are not scored as an AI tell.** Flag `—` only in the `WORD — fragment` label pattern (V13). Do not rewrite ordinary punctuation just to remove dashes. [Ellora](https://getellora.com/research/which-ai-tells-actually-tell/), [Graphite](https://graphite.io/research/ai-tells)
- [ ] **C5. Buttons name the action and its object** ("Add bill", "Mark paid"), never "Submit", "OK", "Get started", "Continue" or "Learn more". The same verb carries through the flow: "Mark paid" leads to "Paid". [frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **C6. Sentence case** on headings, buttons and labels. No Title Case UI and no ALL CAPS. [frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)
- [ ] **C7. No filler text.** No tagline or subtitle under a page title, and no helper sentence the user could act without. Page titles are nouns. [Ferraro, citing @gwevans6: "Delete all text the user can act without"](https://www.robertoferraro.net/coding/ai-slop-in-ui)
- [ ] **C8. Errors say what failed and what to do**, inline next to the field. Grep `Something went wrong|Oops|An error occurred|try again later`. Any hit fails. [NN/g error messages](https://www.nngroup.com/articles/error-message-guidelines/), [catalog A3](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **C9. Typography characters are consistent**: `…` not `...`, curly quotes in prose, and `tabular-nums` on amounts, dates and counts. [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md), [Rauno](https://interfaces.rauno.me/)

### Data and empty states
- [ ] **D1. A fresh install is empty.** Nothing is seeded on first load. Grep `demoData|seed|isDemo` and trace where it is called. [House Style; NN/g demo-data path](https://www.nngroup.com/articles/empty-state-interface-design/)
- [ ] **D2. Sample data, if offered, is opt-in and labeled.** It sits behind "Load sample data", shows a persistent "Sample data" bar with a clear action, and never mixes with real records. NN/g describes an empty state that offers demo data as a second, explicit path. [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/)
- [ ] **D3. No starter-kit placeholders.** Grep `John Doe|Jane Doe|Acme|lorem|example\.com|Lorem ipsum|Test User|foo|bar`. Any hit in shipped data or UI fails. [catalog IM6](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **D4. No invented proof or stock cast.** No fake testimonials, star ratings, "trusted by" counts, or generated avatars (`pravatar`, `dicebear`). [catalog IM4, IM5, CP8](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **D5. Sample records can't be mistaken for Matthew's real data.** Sample people are role labels or "Person A". But sample data should still include one long item name and one missing optional field, so truncation and gaps get exercised. Label it clearly as sample. [DEV, realistic fake data](https://dev.to/binothehencode10/stop-putting-john-doe-in-your-mockups-realistic-fake-data-makes-better-ui-design-452k), [Vercel content handling](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **D6. Every list has an empty state**: one status line plus one action, left-aligned, with no illustration, large icon or emoji. [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/), [Rauno: "Empty states should prompt to create a new item"](https://interfaces.rauno.me/)
- [ ] **D7. "Nothing added" and "no matches for this filter" are different messages.** A blank area with no message fails. [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/)
- [ ] **D8. No celebration states.** No confetti, "All done! 🎉" or streak language. A finished list states the fact. [House Style; gamification is out of scope]

### Interaction and craft
- [ ] **I1. Visible keyboard focus everywhere.** Grep `:focus-visible`. `outline: none` or `outline: 0` without a replacement fails. Tab through every screen. [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md), [OverlayQA](https://overlayqa.com/blog/vibe-coding-problems/)
- [ ] **I2. Hover, active and disabled states exist** on buttons, links, rows and inputs, and hover is wrapped in `@media (hover: hover)`. [OverlayQA](https://overlayqa.com/blog/vibe-coding-problems/), [Rauno](https://interfaces.rauno.me/)
- [ ] **I3. Real controls.** Actions are `<button>`, navigation uses links, every input has a `<label>`, and icon-only buttons have `aria-label`. Grep `<div[^>]*onClick`. [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **I4. Forms work from the keyboard.** Inputs sit in a `<form>` so Enter submits, inputs are 16px so iOS doesn't zoom, and errors appear next to the field with focus moved to the first error. [Rauno](https://interfaces.rauno.me/), [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **I5. Dialogs handle the keyboard.** Escape closes, focus moves into the dialog and returns to the trigger on close, and Tab stays inside. [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **I6. Destructive actions ask first or offer undo**, and never delete immediately. [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **I7. No layout shift.** Font weight doesn't change on hover or selection, long names truncate or wrap without pushing controls, and nothing jumps when a row is checked. [Rauno](https://interfaces.rauno.me/), [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md) Also toggle every checkbox and select in each form at 390px and 1280px: the submit button must stay in the same position. Show dependent fields from the start (disabled when they don't apply) instead of inserting them on click ([@gkurttech](https://x.com/gkurttech/status/2136014514784989589)).
- [ ] **I8. Motion is minimal and respects preferences.** No entrance animations on lists, no hover lift on cards, no `transition: all`, and `prefers-reduced-motion` is honored. Frequent actions such as adding or deleting a list item should not animate. [frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), [Rauno](https://interfaces.rauno.me/), [Emil Kowalski](https://emilkowal.ski/ui/7-practical-animation-tips)
- [ ] **I9. No loading spinner or skeleton for local data.** Reads from the device are instant. [House Style]
- [ ] **I10. Works at 375px and on desktop.** Check 375, 768 and 1280px, plus the widths in between. No horizontal scroll, overlap or cut-off controls. Bottom bars respect `env(safe-area-inset-*)`. Zoom is not disabled (`user-scalable=no` fails). [OverlayQA](https://overlayqa.com/blog/vibe-coding-problems/), [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **I11. Dates and money use `Intl`**, not hand-built format strings. [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **I12. View state survives reload where it matters** (selected tab or filter in the URL hash), so a refresh doesn't drop the user back at the start. [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **I13. Never stack dialogs.** Grep for Modal, Dialog, Confirm, `<dialog>`, `role="dialog"` and `window.confirm`, including global dialogs in App. Open each dialog and trigger its sub-steps and confirmations. Fail if more than one `[role="dialog"], [role="alertdialog"], dialog[open]` element is open at once. Put the sub-step or confirmation inline in the same dialog. Preserve destructive-action safeguards (**I6**). ([@gkurttech](https://x.com/gkurttech/status/2136014514784989589))
- [ ] **I14. The whole record row opens the record.** Grep for separate "View", "Open", "Edit" and "Details" labels. Click the title, the metadata and the empty middle of each record row at 390px and 1280px: all must open the same record. Use one keyboard-accessible button or link with a 16px chevron and a hover background for the whole row. Keep independent actions such as "Mark paid" as separate buttons above the row target; never nest buttons. Grocery rows toggle their checkbox instead. ([@gkurttech](https://x.com/gkurttech/status/2136014514784989589))
- [ ] **I15. Follow the layout of real apps for the same task.** Before adding or changing a flow, compare it with two established apps that do that task and name both in the review notes. Check that fields, totals and the final action appear in the same order: a total or amount to confirm sits directly above the button that commits it. Fail if the order differs without a reason specific to Homebase. ([@gkurttech](https://x.com/gkurttech/status/2136014514784989589))
- [ ] **I16. Any necessary loading skeleton mirrors its content.** Grep `skeleton|spinner|Suspense|loading`. **I9** still wins for local data: don't add a skeleton for instant device reads. If a genuinely slow load needs a skeleton, use one shared skeleton whose page title, row count, row height and columns match the loaded content, and compare the two on screen. A generic grid, or a different skeleton for each list, fails. ([@gkurttech](https://x.com/gkurttech/status/2136014514784989589))

### Scope
- [ ] **S1. No landing, welcome or hero screen, and no onboarding carousel.** The app opens on today's work. [catalog A1](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **S2. No overstuffed home screen.** No "AI insights" banner, tip of the day, getting-started checklist, "What's new" box or quote. [catalog A4](https://github.com/funboy322/avoid-ai-design/blob/main/references/ai-tells-catalog.md)
- [ ] **S3. Settings holds only what the brief needs**: household members, export/import, and optional sample data. No theme picker, accent picker, density setting or profile page. [Linear: opinionated software, "one really good way of doing things"](https://www.figma.com/blog/the-linear-method-opinionated-software/)
- [ ] **S4. Dark mode is all or nothing.** Either it is fully tokenized, or the app is light-only and the dark `theme-color` meta is removed. [House Style; Vercel dark-mode rules](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md)
- [ ] **S5. No AI assistant, chat, smart suggestions, gamification, weather or notification prompts.** [House Style "Do not build"]
- [ ] **S6. Every feature traces to the brief** (calendar, groceries, maintenance, chores, assets and depreciation, bills, inventory and recurring purchases) or to protecting that data (export/import). Anything else is cut. [Refactoring UI summary: don't imply functionality you aren't ready to build](https://github.com/s0xDk/refactoring-ui-skill/blob/master/SKILL.md)
- [ ] **S7. End each review with a removal pass.** List what could be deleted without losing a task. [Ferraro: a second pass that only removes](https://www.robertoferraro.net/coding/ai-slop-in-ui), [frontend-design: "remove one accessory"](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)

### From @gkurttech, Unslop your UI pt. 1 (Dec 24, 2026)
Source: [@gkurttech, "How to unslop your UI, part 1"](https://x.com/gkurttech/status/2136014514784989589), a 63-second video shared by Matthew. New checks are in the Interaction and craft group above.

1. **Colored left borders:** already covered by **V10**. If a row needs a color key, such as a household member, put a small dot before the name and keep the name in text.
2. **Extra explanatory text:** already covered by **C7** and House Style copy voice 2c. Grep helper-text classes as well. Keep errors (**C8**), empty states (**D6**) and warnings about data loss.
3. **Stacked modals:** new check **I13**.
4. **Plain labels:** already covered by **C1**, **C3**, **C7** ("Page titles are nouns") and House Style copy voice 4.
5. **Delete more:** already covered by **S1** and **S2** (welcome banners), **V11** (stat cards), **C7** (subtext the user doesn't need) and **S7** (removal pass).
6. **Badges only for exceptions:** already covered by **V12**.
7. **Fields appearing on click:** already covered by **I7**, now extended with a test for form fields and submit-button position.
8. **Full-row click targets:** new check **I14**.
9. **Study real apps:** new check **I15**. House Style names Things and Linear only as a general style reference.
10. **Loading skeletons:** partly covered by **I9** (no skeleton for local data); new check **I16** covers a skeleton when one is actually needed.

### Reusable grep list
Run from `/workspace/homebase/app`. Hits are leads to inspect, not automatic failures. `—` is listed for the `WORD — fragment` label pattern only (C4).

```bash
cd /workspace/homebase/app
SRC="src index.html"

# Visual defaults
rg -n -i "gradient" $SRC
rg -n -i "indigo|violet|purple|#6366f1|#4f46e5|#8b5cf6|#7c3aed|#a855f7" $SRC
rg -n -i "#d97757|#c2703e|terracotta|fraunces|instrument serif|playfair" $SRC
rg -n -i "backdrop-filter|backdrop-blur" $SRC
rg -n -i "box-shadow" $SRC
rg -n -i "border-(left|top):\s*[2-9]px\s+solid|border-l-[2-9]" $SRC
rg -n -i "border-radius:\s*(1[6-9]|[2-9][0-9]|999|9999)px|rounded-(2xl|3xl|full)|9999px" $SRC
rg -n -i "animate-(ping|pulse|bounce)|confetti|@keyframes" $SRC
rg -n -o "#[0-9a-fA-F]{3,8}\b" src | sort | uniq -c | sort -rn     # off-palette colors
rg -n -o "font-size:\s*[0-9.]+(px|rem)" src | sort | uniq -c          # off-scale type
rg -n -o "(padding|margin|gap)[a-z-]*:\s*[^;]+" src | sort | uniq -c  # off-scale spacing
rg -n -i "font-weight:\s*([1-3]00|[7-9]00|bold)" $SRC
rg -n -i "text-transform:\s*uppercase|letter-spacing" $SRC
rg -n -i "fonts.googleapis|@font-face|font-family:[^;]*inter" $SRC

# Emoji in source (pictographs, symbols, dingbats, flags)
rg -n -P "[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}\x{2190}-\x{21FF}\x{2B50}]" $SRC   # -P is required: rg without it does not read \x{...}

# Copy
rg -n -i "effortless|seamless|supercharge|unlock|elevate|empower|streamline|delve|all-in-one|game.changer|cutting.edge|revolutioni|delight|welcome back|your home,? simplified" $SRC
rg -n -i ">\s*(submit|get started|learn more|click here)\s*<" src --glob '*.tsx'   # visible button text only; type="submit" is fine
rg -n -i "something went wrong|oops|an error occurred|try again later" $SRC
rg -n '!["'\''`<]' src --glob '*.tsx'                                  # exclamation marks in strings/JSX
rg -n "(not (just|only) [^.]{1,40}[.,] (it'?s|but))|\b\w+, \w+, (and )?\w+\.\s*<" src --glob '*.tsx'  # slogan turn / tricolon (manual check)
rg -n " — " $SRC                                                     # WORD — fragment labels only

# Data and placeholders
rg -n -i "john doe|jane doe|acme|lorem ipsum|example\.com|test user" $SRC   # not the HTML placeholder attribute
rg -n -i "pravatar|dicebear|boring-avatars|unsplash" $SRC
rg -n -i "demoData|buildDemo|seed|isDemo" src

# Interaction and craft
rg -n -i "outline:\s*(none|0)" $SRC
rg -n ":focus-visible" src || echo "MISSING :focus-visible"
rg -n "hover: hover" src || echo "MISSING @media (hover: hover)"
rg -n "prefers-reduced-motion" src || echo "no reduced-motion rule (ok only if nothing animates)"
rg -n -i "transition:\s*all" $SRC
rg -n "<div[^>]*onClick|<span[^>]*onClick" src
rg -n -i "user-scalable\s*=\s*no|maximum-scale\s*=\s*1" index.html
rg -n -i "prefers-color-scheme: dark" index.html src                  # dark theme-color / dark mode
rg -n "toLocale|Intl\." src

# From @gkurttech, Unslop your UI pt. 1
rg -n -i 'border-(left|inline-start)|borderLeft|borderInlineStart' src                                   # V10: colored edge on a row
rg -n -i 'field-help|helper[-_]?text|help-text|form-text|field-hint|form-hint|FormDescription|aria-describedby|clicking (this|the)|afterward' src --glob '*.tsx'   # C7 helper text
rg -n '<[A-Za-z0-9.]*(Modal|Dialog|Confirm)[A-Za-z0-9.]*([ >]|$)|<dialog|role="(alert)?dialog"|window\.confirm|showModal|createPortal' src   # I13: trace every dialog that can open from another
rg -n -i "welcome back|goodbye,? |here.?s what.?s happening|here is what is happening|finally (free|organized)" src   # C1, C7, S1
rg -n -i 'badge|pill|className=.*\b(tag|chip)\b' src                                                        # V12
rg -n -i '(^|>)\s*(view|open|edit|details)([[:space:]]+[a-z]+)*\s*(<|$)' src --glob '*.tsx'   # I14: separate buttons on rows
rg -n -i 'skeleton|spinner|suspense|loading|aria-busy' src index.html --glob '!**/tests/**'               # I9, I16 loading states
```

### House Style changes from this research
The House Style below was revised in place. Round 1's ranked items are unchanged.
1. **Font (kept, reason added).** Anthropic's 2025 aesthetics prompt lists "system fonts" among generic choices, but that guidance targets distinctive marketing pages. For a tool, a system stack is fine when it is chosen: no download, and text appears at once ([Ferraro](https://www.robertoferraro.net/coding/ai-slop-in-ui)). The tells are Inter plus tight tracking plus gradient headlines ([Squareblack](https://squareblack.com/slop-typography.html)). Added: never load Inter or another webfont, and no negative `letter-spacing` on headings.
2. **Palette (caution added).** The warm off-white `#FAF9F7` is close to the cream (`#F4F1EA`) that the September 2026 `frontend-design` skill names as a new default. It stays, because that default is cream *plus* a serif display *plus* terracotta. Added a ban on serif display faces and terracotta accents, and on the other second-order looks.
3. **Copy (added).** Added slogan shapes ("Not X. Y.", tricolons), `→` glued to buttons, and `WORD — fragment` labels. Em dashes are explicitly *not* treated as an AI tell.
4. **Copy example (fixed).** "Today · Wed, Dec 30" became "Today, Wed Dec 30", because `A · B · C` meta strings are on Anthropic's template-chrome list.
5. **Sample data (sharpened).** Kept "obviously sample", and added one long name and one missing optional field so truncation and gaps get tested.
6. **Badges and buttons (sharpened).** A badge marks an exception only, and there is one solid primary button per view.
7. **Interaction (added).** Round 1 had no craft section. Added focus-visible, hover, keyboard, dialog focus, layout shift, reduced motion and 375px checks.
8. **Review method (added).** Judge combinations, not single hits. End with a removal pass. Don't swap one default for another.

## Round 7 — Dec 30, 2026, 7:31 AM PT (gkurttech pass)

**Reviewed:** commit 6d70dbb and the live site (same JS and CSS bundles as local `dist`) at 1280px and 390px, against the 10 [@gkurttech](https://x.com/gkurttech/status/2136014514784989589) items only. Screenshots: `team/deslop-shots/r7-*.png`. Sample data was loaded in an isolated browser.

1. **Completing an upkeep task with too little stock opens a second dialog on top of the first.**
   Where: `src/App.tsx:230–249` (the global "Not enough stock" Modal), `src/views/UpkeepView.tsx:101–107, 354–389` (Log completion), and `src/store/HomebaseContext.tsx:382–389`.
   Wrong: on the live site, completing "Sample: Replace HVAC air filter" with 0 filters left put "Not enough stock" over "Log completion: Sample: Replace HVAC air filter". Both dialogs were open, and each had its own Cancel button and green primary button (`r7-shortage.png`). Fails **I13**.
   Fix: add an optional `inlineShortage` argument to `completeUpkeepTask` and store it on the shortage in `HomebaseContext`. Pass `true` only from UpkeepView's completion dialog. Change App's condition to `open={Boolean(shortage && !shortage.inlineShortage)}`. In UpkeepView, if `shortage?.inlineShortage`, render the same message as `<p className="form-error" role="alert">` directly above the footer, and change the submit button to "Complete and set stock to 0". In `handleMarkDone`, handle that second submission by calling `shortage.resolve(true)` and returning without starting another completion; the original submission then closes the dialog. Cancel, Close and Escape in UpkeepView must call `shortage.resolve(false)` for its inline shortage before closing. Chores and Today keep the single global dialog.

2. **Most record rows open only through a separate Edit button or the title text.**
   Where: `src/views/BillsView.tsx:127–176`, `src/views/UpkeepView.tsx:148–200`, `src/views/ChoresView.tsx:117–149`, `src/views/StuffView.tsx:308–362, 382–431`, and `src/views/TodayView.tsx:120–137, 191–209, 226–239`.
   Wrong: Bills, Upkeep, Chores, Inventory and Assets all end in `<button ...>Edit</button>`, and clicking the metadata beside the title did nothing on the live site. Round 3 asked for Agenda rows to open their records, and Calendar now does; on Today, only the `link-title` button opens the record. Only Calendar's `.list-row-link` opens from anywhere on the row. Fails **I14**.
   Fix: delete the row-level "Edit" buttons in `BillsView.tsx`, `UpkeepView.tsx`, `ChoresView.tsx` and `StuffView.tsx`. Make each title a `<button type="button" className="list-row-title link-title row-open">` calling the existing `openEdit`, `openEditInv`, `openEditAsset` or `openSource` handler. Set `position: relative` on the row's main horizontal container (`.split-row` for Bills and Upkeep, a new class on the asset header for Assets, otherwise `.list-row`), and add `.row-open::after { content: ""; position: absolute; inset: 0; }`. Give those containers a shared class, `list-row-open`, with `position: relative; cursor: pointer` and, under `@media (hover: hover)`, `background: var(--surface-subtle)` as on `.list-row-link:hover`; use an inset focus ring on `.row-open:focus-visible::after`. Put `.list-row-actions` and `.meta-link` at `position: relative; z-index: 1` so "Mark paid", "Mark done", History, Schedule and the quantity buttons keep working. Add a 16px `IconChevronRight` to `src/components/Icons.tsx` (`aria-hidden`, color `--text-3`) at the right end of each record row, including Calendar rows, and don't let it intercept clicks. This replaces the part of Round 6 item 4 that moves Bills' "Edit" into the meta line.

3. **Unchecking "All-day event" moves the Calendar dialog's buttons.**
   Where: `src/views/CalendarView.tsx:529–552`, `{!allDay && (...Start time...End time...)}`.
   Wrong: at 1280×900, unchecking "All-day event" inserted Start time and End time. The centered dialog grew from 484px to 568px, and its footer moved from y=618 to y=660. At 390px the bottom sheet grew from 564px to 732px, moving the fields above it (`r7-form-calendar-toggled.png`, `r7-mob-calendar-timed.png`). Fails **I7**.
   Fix: always render the Start time and End time group. Add `disabled={allDay}` to both inputs, and use the existing disabled-input styling. Keep saving `null` for both times when `allDay` is true (`:154–155`). The dialog then opens at its final size.

4. **Three dialogs still explain themselves in extra text.**
   Where: `src/views/UpkeepView.tsx:397–399` (starter library), `src/views/ChoresView.tsx:200`, and `src/views/StuffView.tsx:609–623` (inventory form).
   Wrong: "Pick the routines that apply to your home. Each added task can be customized afterward." says what the dialog title and its "Add" buttons already say. "Assignees (rotates automatically when more than one is selected)" repeats the "Rotation: Person B → Person A" line below it. "The grocery list uses this amount, or more if needed to bring stock above the reorder threshold." adds an explanatory sentence under "Reorder quantity (optional)". Fails **C7**.
   Fix: delete the starter-library paragraph. Change the Chores label to "Assignees" and keep the existing Rotation line. Change the inventory label to "Minimum reorder quantity (optional)", delete `#inv-reorder-help`, and remove `aria-describedby="inv-reorder-help"`. Keep the Settings backup paragraph: it warns that data exists only in this browser.

5. **Today ends with a bordered "View grocery list" button.**
   Where: `src/views/TodayView.tsx:245–255`.
   Wrong: "3 items on the grocery list" sits at the left and a separate bordered "View grocery list" button sits at the far right of the desktop row. It's the same split between content and a "View" button that item 8 removes. Fails **I14**.
   Fix: replace the `section-head` with one `<button type="button" className="list-row list-row-link">` containing the text "3 items on the grocery list" and the same 16px chevron, calling `onNavigate('lists')`. Wrap it in a `.list`, and center its contents vertically.

**Passing:** #1: no list row has a colored left border; member colors are dots, and the calendar's leftover default grid borders are already Round 6 item 1. #4: navigation and headings use plain names such as "Today", "Calendar", "Bills" and "Settings". #5: there is no welcome banner, no stat-card row and no per-row creation timestamp. #6: "Paid", "Done" and "On list" are plain text, and only overdue or due-soon states use warning colors. #9: Bills and Assets put their totals below the list, and payment and save actions sit in the bottom-right of each dialog. #10: there is no generic loading skeleton; the live site briefly showed "Loading household data...", a plain local-read message that follows **I9**. Calendar rows already open across their full width, and each grocery label toggles its item. Deletions use undo or the inline confirmation in Settings.

## Round 6 — Dec 30, 2026, 7:25 AM PT (final round of the overnight build)

**Reviewed:** v1.5 (commit 6d70dbb, CHANGELOG 6:43 AM). I checked the live site at 1280px and 390px across all eight sections, empty and with sample data (`team/deslop-shots/r6-*.png`, script `shoot6.cjs`). There were no console or page errors and no horizontal overflow (scrollWidth 1280 and 390). The grep list found no gradients, violet, uppercase, emoji or off-scale font sizes. `@media (hover: hover)` now wraps every hover rule (9 blocks). The only 9999px radius is `.member-dot`, which is allowed.

**Resolved since Round 5:** all four items and the removal pass. Bills ends with one line: "About $450 a month, $5,400 a year. 2 of 3 on autopay." Bill rows say "Every month" and show Autopay only when it's on, and "Day 5" and "Manual" are gone. Mobile inventory rows are 101–121px with no steppers. Grocery rows no longer show a bare "1", and fully checked groups sit at the bottom without a count. The asset toggle is plain, and salvage is in whole dollars.

### Ranked items

1. **Calendar month cells draw thick, doubled grid lines.**
   Where: `src/styles/app.css:717` (`.cal-cell`), which is rendered as a `<button>` in `src/views/CalendarView.tsx:375`.
   Wrong: `.cal-cell` sets only `border-right` and `border-bottom`, so the browser's default 2px outset button border remains on the top and left. Beside `.cal-grid`'s own 1px top and left rule, every cell edge in `r6-desk-calendar.png` is a heavy grey double line, about 3px. It's the heaviest chrome in the app and works against the House Style's 1px hairlines (**V6** spirit: one boundary per edge).
   Fix: add `border: 0;` as the first declaration in `.cal-cell`, above `border-right: 1px solid var(--border); border-bottom: 1px solid var(--border);`. Also add `border-radius: 0;` so the corners stay square.

2. **Two parallel rules under every page header.**
   Where: `.page-header` (`app.css:306–315`: `border-bottom: 1px solid var(--border); margin-bottom: 24px`) followed by `.list` (`app.css:482`: `border-top: 1px solid var(--border)`).
   Wrong: Bills, Chores, Upkeep and Stuff draw a rule under the title and a second rule 24px lower, where the list starts, with nothing in between (`r6-mob-bills.png` y≈240/264, `r6-mob-chores.png`, `r6-mob-stuff.png` y≈329/354). The empty band looks like a missing row. This is decoration with no content (**S7**).
   Fix: in `.page-header`, delete `border-bottom` and change `margin-bottom` to `16px`. The list's own top rule then separates the header from the content. Today keeps its date under the title, and the "Overdue" list rule does the separating.

3. **Chores rows use label-colon chrome.**
   Where: `src/views/ChoresView.tsx:125` ("Up next: {currentMember.name}") and `:133` ("Last: {formatShortDate(...)}").
   Wrong: on mobile the row reads "● Up next: Person A / Every week  Due today / Last: Dec 23, 2026". It uses the `Label: value` template that Round 3 removed from Upkeep ("Asset: …"), and the year is noise in late December (**V13**, **C7**).
   Fix: render `{currentMember.name} is next`, then `Last done {formatShortDate(...)}`. For an unassigned chore, render "No one assigned" instead of "Unassigned". Drop the year when it's the current year, as Calendar already does (`dates.ts:101`).

4. **Bills mobile rows spend a full line on three mismatched buttons.**
   Where: `src/views/BillsView.tsx`, the row actions around `:170` ("History" / "Hide history").
   Wrong: at 390px each bill gets a 60px action row with "Mark paid" and "History" as bordered buttons and "Edit" as plain text (`r6-mob-bills.png`). Three bills take about 390px. Chores, on the same tab bar, puts its one bordered action top-right beside the title. History is a secondary view with the same weight as the main action (**I10**, **S7**).
   Fix: lay out the row like Chores, with "Mark paid" as the only `btn btn-sm`, right-aligned on the title line. Give "History" the same plain class as "Edit" and put both after the meta tokens: "$180.00  Every month  In 3 days  Autopay   History  Edit". Hide "History" when the bill has no payments.

5. **Sample data breaks sentence case and isn't labeled consistently.**
   Where: `src/lib/demoData.ts:135, 149, 163, 287, 301, 315` and the bill names, with the title→name map at `:9–10`.
   Wrong: "20x25x1 HVAC Filters", "Electric Toothbrush Heads", "Whole Bean Coffee", "Sample: Electric Utility", "Sample: Home & Auto Insurance", "Sample: Water District", "Sample: 4-Ton Heat Pump HVAC" and "Sample: Family SUV" use Title Case, while tasks use sentence case ("Sample: Replace HVAC air filter"). The three inventory items also lack the "Sample:" prefix that every other sample record has (**C6**, **D2**, **D5**).
   Fix: rename them verbatim to "Sample: 20x25x1 HVAC filters", "Sample: Electric toothbrush heads", "Sample: Whole bean coffee", "Sample: Electric utility", "Sample: Home and auto insurance", "Sample: Water district", "Sample: 4-ton heat pump" and "Sample: Family SUV". Update the strings in the `:9–10` map and the grocery items' "For …" links to match.

6. **Member roles are lowercase and in the wrong order.**
   Where: `src/views/SettingsView.tsx:136` (`<span>{m.role}</span>`).
   Wrong: the rows say "Person B / adult" above "Person A / owner" (`r6-desk-settings.png`), while the add-member select says "Adult" (**C6**). Listing B before A looks random.
   Fix: render the role through a label map (`{ owner: 'Owner', adult: 'Adult', child: 'Child' }`, matching the select's options) and sort members by `createdAt` ascending, as Chores' rotation does.

7. **Grocery header: count in parentheses and a crowded mobile toolbar.**
   Where: `src/views/ListsView.tsx:116` ("Clear checked ({checkedCount})") and the header row.
   Wrong: "Clear checked (1)" puts the count in parentheses. At 390px the title, the "All stores" select and that button share one 40px line, and the select is cut down to about 115px (`r6-mob-lists.png`) (**C7**, **I10**).
   Fix: change the label to `Clear {checkedCount} checked`. Below 768px, move the store select out of `.page-header` and put it on its own full-width line above the add-item form.

**Removal pass (S7):** none needed this round. Nothing in v1.5 added chrome, and the Stuff tab counts ("Inventory (3)") are useful. **Open from earlier rounds:** the theme picker (S3) remains, by the Implementor's choice. The `#5B507A` member color is gone from `format.ts`, so that lead is closed.

## Round 5 — Dec 30, 2026, 6:20 AM PT

**Reviewed:** v1.4 (commit 15b993a, CHANGELOG 5:42 AM). I checked the live site at 1280px and 390px across all eight sections, plus Assets and an open schedule (`team/deslop-shots/r5-*.png`). There were no console errors and no horizontal overflow. The grep list found no gradients, violet, stripes, uppercase or off-scale font sizes. Its only hits were the rotation `→` (allowed) and `.modal-panel:focus { outline: none }`, which is fine because the panel isn't a control.

**Resolved since Round 4:** all six items and the removal pass. Agenda shows the next occurrence with its cadence. The Assets KPI strip became "Total book value $37,314 of $48,200 cost". Asset rows use whole dollars. The schedule is flat with "2023 (from Aug)". Today ends with "3 items on the grocery list" and leaves out paid one-time bills. Upkeep says "Every month". The Implementor kept "Book value" over "Worth about" for a sound reason (book value isn't market value), so I accept that.

### Ranked items

1. **Bills has the KPI strip that Assets just lost.**
   Where: `src/views/BillsView.tsx:220–235` ("Monthly normalized $450.00 / Annualized $5,400.00 / Autopay 2 / 3").
   Wrong: it's the same stat-strip pattern removed from Assets in v1.4. "Monthly normalized" and "Annualized" are finance jargon, and "2 / 3" is a ratio with no noun. Fails **V11** (no row of stat/KPI cards) and **C7**.
   Fix: delete the strip. Under the list, as one 14px `--text-2` line matching Assets, show "About $450 a month, $5,400 a year. 2 of 3 on autopay." Use `formatWholeCurrency`.

2. **Bill row cadence is lowercase and redundant.**
   Where: `src/views/BillsView.tsx:132–135` (`{bill.recurrence}`, `Day {bill.dueDay}`, `'Manual'`).
   Wrong: rows read "$180.00  monthly  Day 5  In 3 days  Autopay" and "$600.00  quarterly  Day 1  Jan 21, 2027  Manual". The cadence is lowercase, while every other view now says "Every month". "Day 5" repeats the due date next to it. "Manual" labels the normal case. Fails **C6** (sentence case), **C9** (consistent wording) and **C7**.
   Fix: render cadence through the shared labels in `calendar.ts:69–72` ("Every month", "Every 3 months", "Every year", "One-time"). Delete the `Day {bill.dueDay}` span. Render the autopay token only when `bill.autopay` is true, and delete `'Manual'`.

3. **Mobile inventory rows are about 150px tall.**
   Where: `src/views/StuffView.tsx` (inventory row actions) and the `.list-row-actions` mobile wrap in `src/styles/app.css`.
   Wrong: at 390px each row is two meta lines plus its own line of 44px "−" "+" buttons, "On list" and "Edit" (`r5-mob-stuff.png`). Only about 2.5 items fit above the bottom nav. The steppers are a power-user action shown on every row. Fails **I10** and **S7**.
   Fix: below 768px, hide the steppers (`@media (max-width: 767px) { .qty-stepper { display: none; } }`, after wrapping the two buttons in `<span className="qty-stepper">`) and move quantity into the Edit dialog, where it already exists. Keep "On list" or "Add to list" and "Edit" right-aligned on the first meta line, as desktop does. Put the frequency and next date on the same meta line as the location: "Garage shelf  Costco  Every 3 months  Next Dec 29". The status ("1 filter left, reorder at 2") gets its own line only when it's present.

4. **Grocery list leftovers.**
   Where: `src/views/ListsView.tsx` (row meta and store group header).
   Wrong: "Sourdough loaf" shows a bare "1" as its only meta. "Vallarta  0 remaining" appears as a group header over a list of checked items. Fails **C7**.
   Fix: render the quantity only when `quantity > 1 || unit`, so a lone "1" disappears. When a store group has 0 unchecked items, drop the count. Change `{n} remaining` to show nothing at 0 and move fully checked groups to the bottom of the list.

**Removal pass (S7):** (1) The asset "Hide" toggle still renders with a pressed grey background (`r5-desk-asset-open.png`). Use the plain `.btn btn-sm` style in both states; `aria-expanded` already carries the state. (2) The schedule panel's "Salvage $10,000.00  $208.33/mo" uses cents next to whole-dollar rows. Use `formatWholeCurrency` for salvage and keep cents only in the table. (3) The mobile Calendar Agenda repeats Today's "Overdue" section. Keep it, since it's useful when you jump straight to Calendar, but nothing more needs adding.

## Round 4 — Dec 30, 2026, 5:20 AM PT

**Reviewed:** v1.3 (commit c52993b, CHANGELOG 4:44 AM), which adds recurring calendar projections, monthly depreciation, and the Round 3 fixes. I checked the live site at 1280px and 390px across all eight sections, plus the Assets tab, an open depreciation schedule, and month view (`team/deslop-shots/r4-*.png`). There were no console errors and no horizontal overflow. I re-ran the grep list. It found no off-scale font sizes or spacing, no gradients, and no violet, and every hover rule sits inside `@media (hover: hover)`.

**Resolved since Round 3:** #1 (row buttons are outline now), #2 ("Mark done" and "History" everywhere, and "Add event"), #3 (the asset link replaces "Asset:", and the supply line reads "Uses 1 of … (1 left)"), #5 (agenda rows are links with no per-row buttons), #6 (mobile "Filters" button), #7 (members only in Settings, "Every week"), and the whole removal pass (the "Demo" label, the 60-day agenda with "Show later", and the error copy). #4 is partly done: inventory low stock is no longer red, but Today still lists purchases that are already on the grocery list under **Overdue**. The Implementor records this as a known gap, and item 5 below gives the fix.

### Ranked items

1. **The Agenda is buried under projected repeats.**
   Where: `src/views/CalendarView.tsx` (the agenda list, and `status === 'projected' ? 'Projected'` at line 223).
   Wrong: `r4-mob-calendar.png` shows 60 days in which "Sample: Vacuum downstairs" and "Sample: Take trash bins to curb" each appear about 9 times, and every row is stamped "Projected". The one-off events (Dentist cleaning, Bulk trash pickup) are lost in the list. The agenda is for "what's coming", not a repeat count. Fails **C7** (text the user can act without) and **V12** (a marker on every row is not an exception).
   Fix: in Agenda, show only the **next** occurrence of each recurring source within the 60-day window. Its meta already says the cadence, for example "Chore  Jan 6  Every week  Person B". Keep projections in Month view only. Delete the "Projected" label everywhere. In Month view, the lighter `.cal-entry.projected` style (`--text-secondary`, transparent background) is enough of a cue.

2. **Assets opens with a KPI strip.**
   Where: `src/views/StuffView.tsx:360–380` ("Original cost  $48,200 / Current book value  $37,314 / Accumulated depr.  $10,886 / Annual depr.  $3,410/yr").
   Wrong: four 12px labels over big numbers in a row is the stat-card dashboard pattern. It also uses the abbreviation "depr." twice. A household with three assets doesn't need four totals before the list. Fails **V11** (no row of stat/KPI cards) and **C7**.
   Fix: replace the strip with one 14px `--text-2` line under the list, aligned with the rows: "Total book value $37,314 of $48,200 cost". Delete "Accumulated depr." and "Annual depr.", since they can be derived from the schedule.

3. **Asset rows have too many money tokens, with cents on five-figure amounts.**
   Where: `src/views/StuffView.tsx` around line 405–411 (meta: "Vehicles  Bought Aug 20, 2023  Cost $35,000.00  **Book value $26,458.33**  $2,500.00/yr (34% depr.)").
   Wrong: there are six meta tokens, one in bold. Cents on a $35,000 car are noise. "(34% depr.)" is an abbreviation and repeats what book value against cost already shows. Fails **C7**, **V16** (hierarchy through weight is for the row title, not a mid-line token) and House Style copy rule 6.
   Fix: use `formatWholeCurrency` (it already exists in `dates.ts`) for cost and book value in rows. The meta becomes "Vehicles  Bought Aug 2023  Cost $35,000  Worth about $26,458", all 400 weight and `--text-2`. Delete the `/yr` and `% depr.` span (line 411); the schedule shows both.

4. **The depreciation schedule is a box inside a box inside the list.**
   Where: `src/views/StuffView.tsx:440–470` (expanded panel with a `--surface-subtle` background, then a bordered table inside it) and line 457 (`section-title` "Estimated straight-line depreciation, not a tax calculation").
   Wrong: list row, then a grey panel, then a bordered table makes three nested surfaces. The disclaimer is set as an 18px section heading, so the caveat is the loudest text on screen. The panel's meta line mixes unrelated facts ("Garage  Serial SAMPLE-VIN-03"). The toggle stays shaded as "Hide schedule". Fails **V6** (no cards inside cards) and **C7**.
   Fix: render the schedule directly under the row with no background: `padding: 12px 0 16px; border-top: 1px solid var(--border)`. Make the table borderless, with 1px `--border` row dividers only, and `tabular-nums`. Replace the heading with a 14px `--text-2` line: "Straight-line estimate. Not tax advice." followed by the existing IRS Publication 946 link. Move location and serial into the row meta, or leave them in Edit only. Label the toggle "Schedule" and "Hide" with `aria-expanded`, and give it no pressed background.

5. **Today still puts purchases that are on the grocery list under Overdue.**
   Where: `src/views/TodayView.tsx` (the Overdue grouping) and the CHANGELOG v1.3 known gap.
   Wrong: "20x25x1 HVAC Filters  Buy  …  On grocery list" sits under Overdue next to a real overdue task. If nothing is left to do except shop, it isn't overdue. Fails **V12** (an exception marker only for an exception).
   Fix: leave purchases whose grocery line exists out of Overdue and Next 7 days. If any exist, show one line at the end of Today: "3 items on the grocery list" with the button "View grocery list". Also leave paid one-time bills out of Today (the other known gap).

6. **"Every 1 month" in Upkeep.**
   Where: `src/lib/dates.ts:185` (`'Every ' + months + (months === 1 ? ' month' : ' months')`).
   Wrong: "Every 1 month" next to "Every 3 months". Chores already say "Every month". Fails **C9** (consistent typography and copy).
   Fix: `if (months === 1) return 'Every month'; if (months === 12) return 'Every year';`. Do the same in line 187: `days === 1 → 'Every day'` and `days % 7 === 0 → 'Every N weeks'` (or "Every week" for 7).

**Removal pass (S7):** (1) The "Months" column in the schedule only matters for the first and last year, so delete it and show "2023 (from Aug)" in the Year cell. (2) The "Export CSV" button is fine. Keep it as the only export on the panel. (3) The desktop calendar filters still sit on two lines (six checkboxes plus the "Everyone" select). Put the select on the same row as the checkboxes so the grid moves up 48px.

## Round 3 — Dec 30, 2026, 4:20 AM PT

**Reviewed:** v1.2 (commit f2d7688, CHANGELOG 3:43 AM): the supply links, the history records, and the Round 2 fixes. I checked the live site at 1280px and 390px, empty and with sample data, across all eight sections (`team/deslop-shots/r3-*.png`). There were no console errors and no horizontal overflow. I re-ran the full grep list.

**Resolved since Round 2:** all eight items. Entry titles are plain, with the type as the first meta token. Mobile defaults to Agenda. The calendar stripes are gone. Dates read "Jan 1, 2027" and times "9:30 – 10:30 AM". Quantities are pluralized ("1 filter left"). Today's subtitle is "Wed, Dec 30". Row buttons are 14px, and the steppers are 36–44px. Every `:hover` rule is inside `@media (hover: hover)`. Member colors come from one `MEMBER_COLORS` in `src/lib/format.ts`, now without the violet. Every `font-size` and spacing value in the grep output is on scale, except `ChoresView.tsx:117 padding: '4px 8px'`, which is on scale. From the removal pass, the grocery reason labels and the sample-data button on the empty Today screen are gone. **Still open:** the Appearance picker (S3), which the Implementor rejected again. I'm not raising it again.

### Ranked items

1. **Upkeep and Chores show a solid primary button on every row.**
   Where: `src/views/UpkeepView.tsx:162` and `src/views/ChoresView.tsx:193` (`className="btn btn-primary btn-sm"`), plus `BillsView.tsx:171`.
   Wrong: Upkeep shows four solid green buttons at once ("Add task" plus three "Mark done"), and Chores and Bills do the same. Today uses outline buttons for the same action, so one action has two weights. Fails **V18** (one solid primary per view).
   Fix: change the row buttons to `className="btn btn-sm"`, the outline style Today already uses. Keep `btn-primary` only on the page's add button and on dialog submit buttons.

2. **One action has three labels, and so does history.**
   Where: `ChoresView.tsx:196` ("Done"), `UpkeepView.tsx:176` (`Log (${history.length})`), `BillsView.tsx:186` (`History (${payments.length})`).
   Wrong: Today says "Mark done" and Chores says "Done" for the same action. Upkeep calls its past completions "Log" and Bills calls theirs "History". "Log (0)" is a button that opens nothing useful. Fails **C5** (buttons name the action and its object) and **C7**.
   Fix: change "Done" to "Mark done". Use `History` in both views, with no count in the label, and don't render the button when `history.length === 0`. In `CalendarView.tsx:402`, change "Add family event" to "Add event" so it matches the button that opens it.

3. **Upkeep's second meta line is a `Label: value` dump.**
   Where: `src/views/UpkeepView.tsx`, the row meta, for example "Asset: Sample: 4-Ton Heat Pump HVAC   20x25x1 HVAC Filters: uses 1, 1 filter left".
   Wrong: the label-colon chrome stacks two colons in one line ("Asset: Sample: …"). "Uses 1, 1 filter left" makes you parse two numbers. With the first line, a row carries seven meta tokens. Fails **V13** (template label chrome) and **C7**.
   Fix: drop the `Asset:` prefix and render the asset name as a link-styled 14px `--text-2` span. Rewrite the supply token as "Uses 1 of 20x25x1 HVAC Filters (1 left)". Move the "Last: Sep 29, 2026" token into the History panel, since the due status already answers "when".

4. **Rows on Today and Stuff carry two status markers, and red is used for low stock.**
   Where: `src/views/TodayView.tsx` ("Buy" rows: "1 day overdue … 1 filter left Low stock"), `src/views/StuffView.tsx:283` (red "1 filter left, reorder at 2").
   Wrong: a purchase row shows both "1 day overdue" and "Low stock", which is two exception markers. "Low stock" repeats "1 filter left". These items are already on the grocery list automatically, so "overdue" is false urgency. Stuff renders low stock in `--danger`, which the House Style reserves for overdue items, destructive actions and errors. Fails **V12** (one status marker per row, for an exception only) and the palette rule "color carries meaning".
   Fix: on Today, delete the "Low stock" token. For a purchase whose grocery line exists, replace the due marker with plain "On grocery list" in `--text-2`. In StuffView, color the low-stock text `var(--warning)`, not `--danger`.

5. **Mobile Agenda has a different bordered button on every row.**
   Where: `src/lib/calendar.ts:155–160` (labels "Edit event", "Open bill", "Open task", "Open inventory", "Open asset") and the agenda row in `src/views/CalendarView.tsx`.
   Wrong: `r3-mob-calendar.png` shows 18 outline buttons in a single column, with five different labels, and they take about 40% of each row's width, so titles wrap to two lines. The row already identifies its source. Fails **V19** (few, consistent controls) and **C7**.
   Fix: make the whole agenda row a `<button type="button" className="list-row list-row-link">` that opens the source record, with an `aria-label` like `Open {title}`. Delete `openLabel()` and the per-row buttons. Add a `@media (hover: hover)` row hover using `--surface-2`.

6. **Calendar filters take 140px before the first entry on mobile.**
   Where: `src/views/CalendarView.tsx`, the six type checkboxes plus the "Everyone" select.
   Wrong: at 390px the header, the Month/Agenda toggle, "Export .ics", "Add event", two rows of checkboxes and a select all come before any data. Fails **I10** and the House Style rule to open on the work.
   Fix: below 768px, collapse the checkboxes and the select behind one `<button className="btn btn-sm">Filters</button>`. When any type is hidden or a member is chosen, label it "Filters (2)". It opens the existing controls inline. Keep the desktop layout as it is.

7. **Chores duplicates Settings' member manager, and its cadence copy doesn't match.**
   Where: `src/views/ChoresView.tsx:100–135` (the "Household members (2)" section with the "Add member..." quick-add) and the chore meta "weekly".
   Wrong: members are managed in two places, and the chips appear unsorted ("Person B, Person A"). Chore rows say "weekly" in lowercase while Upkeep and Stuff say "Every 3 months". "Up next: Person A" plus "Rotation: Person A → Person B" names the same person twice. Fails **S7** (removal), **C6** and **C7**.
   Fix: delete the members section from ChoresView and leave it in Settings. Where Chores has no members, use the empty line "Add household members in Settings to rotate chores." with the button "Open Settings". Render cadence as "Every week", "Every 2 weeks" or "Every month". Keep "Up next: Person A" and show the rotation only in the edit dialog.

**Removal pass (S7):** (1) The "Demo" label next to the brand in the mobile header (`App.tsx:131`) repeats the sample-data bar directly below it, so delete it. (2) The Agenda "Upcoming" list runs to warranty dates in 2028 and 2034. Limit Agenda to the next 60 days, and show the button "Show later" for the rest. (3) Error copy is mostly fine (the "Not enough stock" dialog is clear). The one weak line is `HomebaseContext.tsx:386` "Could not complete the task. Try again." Change it to "Couldn't save this completion. Your data wasn't changed. Try again." (**C8**).

## Round 2 — Dec 30, 2026, 3:25 AM PT

**Reviewed:** v1.1 (commit a74403b, CHANGELOG 2:41 AM). Live site at desktop 1280px and mobile 390px, empty and with sample data loaded, all eight sections. Screenshots: `team/deslop-shots/r2-*.png`. No console errors and no horizontal overflow. Ran the full grep list against `src` and `index.html`.

**Resolved since Round 1:** #1 (opens on Today), #3 (rows with dividers, no nested cards), #4 (nav icons and decorative icons gone), #6 (one-line empty states), #7 (sample data is opt-in, labeled "Sample: …" and "Person A/B", with the "Sample data. Not your household." bar). #2 is mostly done: every `font-size` is now 12/14/16/18/24, there is no `text-transform: uppercase`, and the only `letter-spacing` is the allowed 0.02em. The 2:08 AM leads on uppercase labels, negative heading tracking and off-scale font sizes are fixed. The only 9999px radius left is `.member-dot`, which the House Style allows. **Not slop:** the `' → '` in `ChoresView.tsx:160` joins a rotation order ("Person A → Person B"). It is data, not a `→` glued to a link, so keep it. **Still open:** colored left borders, no `@media (hover: hover)`, member color `#5B507A`, and the theme picker (S3, which the Implementor rejected; see the removal pass).

### Ranked items

1. **Remove the type prefixes from entry titles.**
   Where: `src/lib/calendar.ts` lines 87, 91, 97, 102, 107 (`'Bill: ' +`, `'Upkeep: ' +`, `'Chore: ' +`, `'Buy: ' +`, `'Warranty expires: ' +`), and `src/lib/ics.ts:92`.
   Wrong: every Today and Calendar row starts with a category word, so sample rows read "Upkeep: Sample: Replace HVAC air filter". In month cells the prefix uses up the width, and you get "Upkeep: Sample:…", "Buy: 20x25x1 HV…", and on mobile "Upk…" and "Cho…" with no task name visible. Fails **C7** (text the user can act without), **V13** (`WORD: fragment` label chrome) and **I10**.
   Fix: pass the plain title (`b.payee`, `t.title`, `c.title`, `inv.name`, `asset.name`) and keep `kind` as its own field. Render the kind only as the first token of the 14px `--text-2` meta line, as its own span inside the existing 12px meta gap, with no `·`: "Upkeep  HVAC & Air", "Chore  Person A", "Buy  Costco", "Warranty ends  Appliances". Month-grid cells show the title only. In the .ics export, use the plain title and put the kind in `CATEGORIES:`.

2. **Mobile month grid can't be read. Make Agenda the default below 768px and show dots in month cells.**
   Where: `src/views/CalendarView.tsx` (view toggle default) and the `.cal-entry` styles in `src/styles/app.css`.
   Wrong: at 390px each day cell is about 44px wide, so entries truncate to 3 letters ("Upk…", "Bill:…", "Sa…"). That's 21 truncated chips that carry no information (see `r2-mob-calendar.png`). Fails **I10**.
   Fix: `const [view, setView] = useState(window.matchMedia('(min-width: 768px)').matches ? 'month' : 'agenda')`. When month view is used on mobile, add `@media (max-width: 767px) { .cal-entry { display: none; } }` and render one 6px `--text-2` dot per entry, at most 3 per day, with `gap: 4px`. The "Scheduled on Dec 30" list below already shows the full entries.

3. **Delete the colored edge stripes on calendar entries.**
   Where: `src/styles/app.css` lines 786–800, `.cal-entry.kind-event/-bill/-upkeep/-chore { border-left: 2px solid … }`.
   Wrong: there are four stripe colors with no legend. Bills get `--warning`, which the House Style reserves for "due soon", so every bill looks due soon. Fails **V10** (no colored edge stripes) and the palette rule "use color only to carry meaning".
   Fix: delete all four rules. Keep `.cal-entry` as `background: var(--surface-subtle)` with no border. Use `color: var(--danger)` only on entries that are overdue.

4. **Format dates and times for a person.**
   Where: `src/lib/dates.ts:103` (`year: '2-digit'`), `src/lib/calendar.ts:82` (`ev.startTime + '–' + ev.endTime`), `src/views/StuffView.tsx:287` (`Every {item.cadenceDays}d`).
   Wrong: "Jan 1, 27" reads like January 1–27. "09:30–10:30" and "18:00–20:30" are raw 24-hour strings in a US household app. "Every 90d · Next Jan 1, 27" is shorthand. Fails **I11** (dates use `Intl`) and House Style copy rule 6.
   Fix: in `formatCompactDate`, use `year: 'numeric'` ("Jan 1, 2027"). Format times with `new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).formatRange(start, end)`, which gives "9:30 – 10:30 AM" and "6:00 – 8:30 PM". Rewrite cadence as `Every {n} days`, or "Every 3 months" when `n % 30 === 0`. Rewrite `Next …` as "Next Jan 1".

5. **Fix the plural errors in quantities.**
   Where: `src/lib/calendar.ts:103`, `src/views/TodayView.tsx:206`, `src/views/StuffView.tsx:283`.
   Wrong: "1 filters", "1 heads", "1 bags (reorder at 1)" show on Today, Stuff and Calendar. This is the most visible correctness bug in the build. Fails **I11** and **C9**.
   Fix: add one helper, `formatQty(n, unit)`, in `src/lib/dates.ts` (or a new `src/lib/format.ts`): `const one = new Intl.PluralRules('en-US').select(n) === 'one'; return \`${n} ${one ? singular(unit) : unit}\``, with `singular` removing a trailing "s". Use it in all three places. Rewrite "(reorder at 2)" as "1 left, reorder at 2".

6. **Remove the `A · B` meta lines from the page headers.**
   Where: `src/views/TodayView.tsx:152` (`{formattedToday} · {household?.name ?? 'My Household'}`), the Lists header ("6 open · 1 checked"), and the heading "Events in the next 7 days".
   Wrong: the household name already shows in the sidebar and in the mobile header. The Lists counts repeat the "3 remaining" on each store group. "Next 7 days" and "Events in the next 7 days" appear as sibling headings and read as duplicates. Fails **V13** (`A · B · C` meta strings) and **C7**.
   Fix: change the Today subtitle to `weekday: 'short', month: 'short', day: 'numeric'` with no household, so it reads "Wed, Dec 30". Delete the Lists subtitle. Rename "Events in the next 7 days" to "Events".

7. **Row buttons are too small to tap.**
   Where: `src/styles/app.css:411` `.btn-sm { min-height: 32px; padding: 4px 8px; font-size: 12px; }`, and the "−" and "+" steppers in `src/views/StuffView.tsx:294–310`.
   Wrong: "Mark done", "Remove", "View grocery list" and the steppers render at 12px text. The steppers are about 20px wide (`r2-desk-stuff.png`). That is under WCAG 2.2's 24px minimum target (SC 2.5.8) and far under Apple's 44pt touch target, on an app the Implementor kept phone-first. 12px is the House Style's "small label" role, not a button. Fails **V16** and **I10**.
   Fix: `.btn-sm { min-height: 36px; padding: 8px 12px; font-size: 14px; line-height: 20px; }` plus `@media (pointer: coarse) { .btn-sm { min-height: 44px; min-width: 44px; } }`. Make "View grocery list" a `.btn-sm` like "Mark done" rather than bare text, so the row actions match.

8. **Token cleanup: hover media query, the violet member color, and off-scale inline spacing.**
   Where: `src/styles/app.css` (10 `:hover` rules), `src/views/ChoresView.tsx:77` and `src/views/SettingsView.tsx:7` (member palette), and the inline styles listed below.
   Wrong: (a) no `@media (hover: hover)`, so hover states stick after a tap on iOS (**I2**, House Style). (b) `#5B507A` has a hue of 256°, a muted violet (**V2**), and the palette array is copied in two files. (c) Off-scale values: `padding: '6px 0'` in `BillsView.tsx:209`, `StuffView.tsx:459` and `UpkeepView.tsx:189`; `margin: '0 0 10px'` in `StuffView.tsx:422`; `minHeight: 30` and `width: 145` in `ChoresView.tsx:129`; `padding: 2px 4px` at `app.css:777`; `+ 80px` at `app.css:1040` (**V16**).
   Fix: (a) wrap every `:hover` rule in `@media (hover: hover) { … }`. (b) Replace `#5B507A` with the olive `#6B6438`, and export one `MEMBER_COLORS = ['#1F5E4B', '#4A5D73', '#7A543E', '#6B6438', '#3D6B6B']` from `src/lib/` for both files to import. (c) Change `6px 0` to `4px 0`, `10px` to `8px`, `minHeight: 30` to `44` (drop the inline `padding` and use `.input`), `width: 145` to `160`, `2px 4px` to `4px 4px`, and `80px` to `64px`.

**Removal pass (S7):** (1) The Settings "Appearance: System / Light / Dark" picker still fails **S3**. The Implementor kept it. If dark mode stays, keep "follow the system" and delete the picker, which removes a setting nobody needs to make. (2) The `ListsView.tsx:10` reason line "Low stock and recurring" under grocery rows doesn't change what anyone buys, so delete it and keep the quantity and "For Garage shelf". (3) The empty Today offers "Load sample data" as a peer of the primary action. Leave sample data in Settings only and keep the single "Open upkeep library" button.

## Round 1 — 2026-12-30

**What was reviewed:** Only the scaffold. As of 2:00 AM PT, `/workspace/homebase/app/` held just `package.json` (Vite + React 19 + TS), `vite.config.ts` (`base: '/homebase/'`), `tsconfig.json`, and `index.html`. There is no `src/` yet. `index.html` sets `<title>Homebase</title>` and theme colors `#FAF9F6` (light) and `#111315` (dark). The dark one suggests a dark mode is planned; see the palette note below. `github.com/armstrma/homebase` returned 404, and so did the live site https://armstrma.github.io/homebase/ ("Site not found"). So this round is a **preventive spec**: a House Style plus 8 ranked rules for v1. Round 2 will review the real code and screens against them, file by file.

### Homebase House Style

Homebase is a tool Matthew's household uses every week. It is not a landing page and not a product pitch. It should look like a well-kept paper planner or a Things/Linear-style list app: quiet, dense enough to scan, and specific. If a screen could pass for a SaaS marketing template, it's wrong.

#### Type scale
Font: system stack only. `font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;`. Don't load a webfont, and never load Inter. The system stack is a deliberate choice for a tool: nothing to download, and text appears at once. What reads as generated is Inter paired with tight tracking and gradient headlines, not a system font someone picked on purpose ([Ferraro](https://www.robertoferraro.net/coding/ai-slop-in-ui), [Squareblack](https://squareblack.com/slop-typography.html)). No negative `letter-spacing` on headings. Use two weights only: **400** and **600**. Never use 300 or lighter, and never use 700/800 display weights. Use `px` or `rem`, never `em`, for font sizes.

| Role | Size | Weight | Line-height | Color |
|---|---|---|---|---|
| Page title (one per screen) | 24px / 1.5rem | 600 | 32px (1.33) | `--text` |
| Section heading | 18px / 1.125rem | 600 | 24px (1.33) | `--text` |
| Row title / body / inputs / buttons | 16px / 1rem | 400 (600 for emphasis) | 24px (1.5) | `--text` |
| Secondary text (meta: due date, assignee, store) | 14px / 0.875rem | 400 | 20px (1.43) | `--text-2` |
| Small labels (column headers, counts) | 12px / 0.75rem | 600 | 16px | `--text-3` |

- Only these five sizes. No 13, 15, 17, 20, 22, 28, 30 or 36px anywhere.
- Inputs stay at 16px so iOS doesn't zoom in when one gets focus.
- Make hierarchy with weight and color, not with bigger type. A row title is 16px/600, and its meta line is 14px/400 in `--text-2`.
- Sentence case everywhere. No ALL CAPS headings and no `letter-spacing` tricks. The one exception is 12px column labels, which may use `letter-spacing: 0.02em`.
- Numbers in lists, money and dates: `font-variant-numeric: tabular-nums;`.

#### Spacing scale
Allowed values: **4, 8, 12, 16, 24, 32, 48, 64**. Nothing else (no 6, 10, 14, 18, 20, 28).
- Page gutter: 16px on mobile, 32px on desktop (≥768px). Content max-width: 960px, left-aligned, not centered text.
- List row: padding 12px 0 (mobile) or 12px 16px, min-height 48px for touch. Separate rows with a 1px `--border` divider, not with a card each.
- Gap between a label and its control: 4px. Between form fields: 16px. Between sections: 32px. Between a section heading and its content: 12px.
- Card padding, if a card is really needed: 16px.
- Border radius: **6px** for buttons, inputs and cards. **4px** for small tags. No pills (`9999px`) except a round checkbox or avatar. No 16px+ "squircle" cards.
- Borders: 1px solid `--border`. Shadows: none on flat content. Use one shadow only, for menus and dialogs: `0 4px 6px rgba(28, 27, 24, 0.12)`. No colored or glowing shadows.

#### Color palette
One accent: a deep pine green. Warm neutral greys. No purple, indigo, violet or blue-to-purple gradients anywhere, and no gradients at all.

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#FAF9F7` | Page background (warm off-white) |
| `--surface` | `#FFFFFF` | Lists, forms, dialogs |
| `--surface-2` | `#F1EFEA` | Hover/selected row, subtle grouping |
| `--border` | `#E3E0DA` | Dividers, input borders |
| `--border-strong` | `#CFCAC1` | Input border on hover, checkbox outline |
| `--text` | `#1C1B18` | Primary text (16.4:1 on bg) |
| `--text-2` | `#5C5852` | Secondary text (6.7:1 on bg) |
| `--text-3` | `#6E6A63` | Small labels, placeholders (5.1:1 on bg, still AA) |
| `--accent` | `#2F5D50` | Primary buttons, links, active nav, focus ring (7.5:1 with white) |
| `--accent-hover` | `#274D42` | Primary button hover |
| `--accent-tint` | `#E8EFEC` | Selected nav background, accent tag background |
| `--danger` | `#B42318` | Overdue, destructive actions, errors. Tint `#FBEAE8` |
| `--warning` | `#8A5A00` | Due soon. Tint `#FBF1DC` |
| `--success` | `#1F6B45` | Paid / done confirmations only. Tint `#E6F2EB` |

- Second-order defaults: the warm off-white background is close to the cream (`#F4F1EA`) that Anthropic's September 2026 `frontend-design` skill names as a new AI default. That default is cream *plus* a high-contrast serif display *plus* a terracotta accent. So: no serif display face, no terracotta or clay accent (near `#D97757`), no near-black page with an acid-green accent, and no broadsheet styling (zero radius, hairlines, monospace labels). ([frontend-design SKILL.md](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md))
- Don't use `#8A857C` or lighter for text (3.7:1, fails AA). Don't use `--border` colors for text.
- A badge marks an exception only. Normal states are plain text or nothing ([Ferraro](https://www.robertoferraro.net/coding/ai-slop-in-ui)).
- Use color only to carry meaning: overdue, due soon, done, selected. Don't color-code every category with a rainbow. If calendar members need colors, use at most 6 muted hues, and always show the name as text too.
- Focus ring: `outline: 2px solid #2F5D50; outline-offset: 2px;` on `:focus-visible`. Never `outline: none` without this replacement.
- Hover states on buttons, links and rows, wrapped in `@media (hover: hover)` so touch doesn't leave a stuck hover.
- Dark mode: skip it in v1 unless it's done properly with tokens. A half-done dark mode is worse than none. `index.html` already declares a dark `theme-color` of `#111315`. If v1 ships light-only, remove that meta tag so the browser chrome doesn't go dark around a light page.

#### Copy voice
Plain, specific, short. Write like a household member's note, not like a product launch. Name the thing and the action.

Rules:
1. No marketing adjectives or verbs: effortlessly, seamlessly, smart, powerful, beautiful, delightful, unlock, supercharge, streamline, elevate, "all-in-one", "your home, simplified".
2. No exclamation marks. No emoji in UI text, headings, buttons or empty states.
2a. No slogan shapes: no "Not X. Y." or "It's not a…, it's a…" lines, and no three-adjective taglines. These held up as tells better than single words did ([Ellora](https://getellora.com/research/which-ai-tells-actually-tell/)).
2b. No `→` glued to button or link text, and no `WORD — fragment` labels. An em dash on its own is not an AI tell: Ellora found em dashes more often in human writing than in AI imitations, so don't rewrite ordinary punctuation to remove them.
2c. Delete any text the user could act without, including helper sentences under headings ([Ferraro](https://www.robertoferraro.net/coding/ai-slop-in-ui)).
3. Buttons are verb + noun: "Add item", "Mark paid", "Log service". Not "Submit", "OK", "Let's go!", "Get started".
4. Headings are nouns: "Groceries", "Bills", "Maintenance". Not "Welcome to Homebase 👋" or "Your Grocery Hub".
5. No taglines or subtitles under page titles. If a subtitle doesn't add a fact, delete it.
6. Dates are concrete: "Due Jan 12", "3 days overdue", "Every 3 months". Not "Coming up soon!".
7. Errors say what happened and what to do: "Enter an amount." Not "Oops! Something went wrong 😅".

Before → after:
| Before (slop) | After |
|---|---|
| "Effortlessly manage your home!" | (delete; the page title "Homebase" is enough) |
| "Welcome back! Here's what's happening in your home today ✨" | "Today, Wed Dec 30" |
| "Stay on top of your maintenance tasks with ease" | (delete) |
| "Oops! Nothing here yet 🎉" | "No bills due this month." |
| "Submit" | "Add bill" |
| "Are you sure you want to delete this item? This action cannot be undone." | Confirm dialog "Delete “Milk”?" with buttons "Delete" / "Cancel" |
| "Smart Insights" | (delete the feature) |

#### Empty states
NN/g: an empty state should say what the state is and give a direct way to act. It should not be decoration.
- Pattern: **one line of status + one action.** Optional second line only if it teaches something non-obvious (one sentence, max).
- Left-aligned where the list would start. No illustration, no large icon, no emoji, no centered hero block.
- Exact copy per area:
  - Groceries: "Grocery list is empty." + button "Add item"
  - Calendar: "Nothing scheduled for this week." + button "Add event"
  - Maintenance: "No maintenance tasks yet." + button "Add task". Optional line: "Example: replace toothbrush heads every 3 months."
  - Chores: "No chores assigned." + button "Add chore"
  - Bills: "No bills added." + button "Add bill"
  - Assets: "No assets logged." + button "Add asset"
  - Inventory: "Inventory is empty." + button "Add item"
  - Filtered/search with no results: "No matches for “{query}”." + text button "Clear search". Never show the "nothing added yet" message when a filter is hiding items.
- A "done for today" state is a status, not a celebration: "All chores done today." No confetti.

#### Sample data rules
- **Default is empty.** A fresh install shows the empty states above, not prefilled content.
- If demo data is needed for review, put it behind an explicit "Load sample data" action in Settings, and show a persistent bar while it's loaded: "Sample data. Not your household." with a "Clear sample data" button.
- Never mix sample and real records. Never seed silently on first load.
- Sample names must be obviously generic ("Sample: Replace HVAC filter"), and sample people are "Person A", "Person B", or role labels. No realistic fake family members, addresses, account numbers or dollar amounts that could be mistaken for Matthew's real data. Within that limit, include one long item name and one record with a missing optional field, so truncation and gaps get tested ([DEV, realistic fake data](https://dev.to/binothehencode10/stop-putting-john-doe-in-your-mockups-realistic-fake-data-makes-better-ui-design-452k)).
- Maintenance templates (toothbrush heads every 3 months, HVAC filter, smoke detector batteries) are fine as **suggestions the user picks from**, clearly labeled "Suggested", and not pre-inserted as if they were already tracked.

#### Interaction and craft (added after research)
Generated apps usually render the resting state and skip the rest ([OverlayQA](https://overlayqa.com/blog/vibe-coding-problems/)). Every screen needs:
- Visible `:focus-visible` ring on every interactive element. Every screen usable by keyboard alone, including dialogs: Escape closes, focus enters the dialog and returns to the trigger.
- Hover, active and disabled states on buttons, links, rows and inputs.
- Real `<button>` and `<label>` elements, `aria-label` on icon-only buttons, and inputs inside a `<form>` so Enter submits.
- Confirm or undo before any delete.
- No layout shift: no weight change on hover or selection, and long names truncate or wrap without moving controls.
- No entrance animations, no hover lift, no `transition: all`. Honor `prefers-reduced-motion`.
- One solid primary button per view.
- Works at 375px, 768px and 1280px with no horizontal scroll. Zoom not disabled.

#### Do not build (v1)
- Landing/hero page, "Welcome to Homebase" screen, onboarding carousel, feature tour.
- Dashboard of stat cards ("Total tasks: 12", "Completion rate 87%") and charts that don't drive an action. Depreciation charts are fine only on the asset detail.
- AI assistant, chat, "smart suggestions", generated summaries.
- Gamification: points, streaks, badges, leaderboards, confetti, emoji reactions.
- Motivational quotes, weather widget, news, tips carousel.
- Theme picker, accent color picker, avatar upload, profile pages.
- Gradients, glassmorphism, background blobs, animated illustrations, skeleton shimmer on local data (it's instant).
- Notification permission prompts, install-app banners, cookie banners.
- Emoji used as icons. If icons are needed, use one consistent inline SVG set (e.g. Lucide) at 16 or 20px, and only where an icon is faster to recognize than a word. Navigation labels are text.
- Cards inside cards. Group with headings and dividers.

### Ranked items (rules for v1, since no code exists yet)

1. **Open on today's work, not a welcome screen.**
   Where: app shell / home route (`src/App.tsx`, home view).
   Wrong: a hero with the logo, a tagline and feature cards, or a dashboard of counters.
   Fix: the first screen is "Today": overdue and due-today maintenance, chores and bills, plus the next calendar events, as plain lists under 18px/600 section headings. Nav is a text list: Today, Calendar, Groceries, Chores, Maintenance, Bills, Assets, Inventory. On mobile, use a bottom bar with at most 5 items (Today, Calendar, Groceries, Maintenance, More).

2. **Use the tokens above, and nothing else.**
   Where: `src/index.css` / `src/styles/*` / any Tailwind config.
   Wrong: framework defaults (indigo/violet `#6366F1`, `#8B5CF6`), ad hoc greys, 13/15/17px sizes, 14/18/20px paddings.
   Fix: define the palette, type and spacing as CSS custom properties exactly as listed in the House Style. Grep before shipping: no `gradient`, no `#6366f1`/`#8b5cf6`/`purple`/`violet`/`indigo`, no `border-radius: 9999` on buttons or badges, no `box-shadow` with a color other than neutral.

3. **Lists, not cards inside cards.**
   Where: every list view (groceries, chores, bills, maintenance, inventory).
   Wrong: each item as a rounded shadowed card, inside a section card, inside a page card. Three borders deep.
   Fix: one surface per page at most. Rows are separated by 1px `--border` dividers, with 12px vertical padding and min-height 48px. Row layout: checkbox or status at left, title 16px/600, meta 14px `--text-2` below or right-aligned (due date, assignee, amount with tabular nums). Actions appear on hover/focus or in a row menu, not as three icon buttons on every row.

4. **Cut badges and icons down to meaning.**
   Where: list rows, nav, headings.
   Wrong: an emoji or icon on every heading, a colored pill for category + priority + assignee + status on one row.
   Fix: at most **one** status marker per row, and only when it changes what the user does: "Overdue" (danger text, no pill background needed) or "Due in 2 days". Category and assignee are plain 14px `--text-2` text. Nav items are text only.

5. **Plain copy, per the voice rules.**
   Where: all headings, buttons, subtitles, toasts.
   Wrong: "Effortlessly manage your home!", "Welcome back 👋", "Submit".
   Fix: page titles are nouns ("Groceries"). Buttons are verb + noun ("Add item", "Mark paid"). No subtitles under titles, no exclamation marks, no emoji. Use the before/after table above.

6. **Empty states: one status line and one action.**
   Where: each list's empty branch.
   Wrong: a big centered icon or illustration, "Nothing here yet! 🎉", or a blank area with no message.
   Fix: use the exact strings in the Empty states section, left-aligned, 16px `--text-2`, with the add button right below. Tell "no items" apart from "no matches for this filter".

7. **No silent sample data.**
   Where: seed/initial state (`src/data/*`, store initialization, localStorage defaults).
   Wrong: first load prefilled with realistic fake bills, family members and amounts.
   Fix: start empty. If demo data is included, gate it behind "Load sample data" in Settings and show the "Sample data. Not your household." bar with "Clear sample data". Suggested maintenance templates are offered as a pick list, not inserted.

8. **Keep scope to the brief; don't add filler features.**
   Where: routes and nav.
   Wrong: adding insights, streaks, an AI helper, weather, quotes or a theme picker to make the app feel "complete".
   Fix: build only the brief's areas (calendar, groceries, maintenance, chores, assets + depreciation, bills, inventory/recurring purchases), linked where it helps (a recurring purchase can add to groceries; a maintenance task can link to an asset). Everything in "Do not build" stays out. Also include export/import of the local data as a plain JSON file in Settings, because device-only data with no backup is a real risk. Label it "Export data" / "Import data".

### Principles
- AI-slop tells: purple-to-pink gradients, emoji as icons, cards inside cards, glowing colored shadows, everything pill-round, a new grey per element, near-identical text sizes, everything centered, off-scale spacing, low-contrast grey text. The fix is a short list of allowed values. [Strict, "AI slop in UI: the tells"](https://strictthemes.com/guides/ai-slop-ui-tells/)
- Design from scales. Spacing 4/8/12/16/24/32/48, type 12/14/16/18/20/24, two font weights, 8–10 greys, hierarchy through weight and color rather than size, and start with too much whitespace. [Refactoring UI (Wathan & Schoger), summarized](https://refactoringui.com/)
- Empty states should communicate system status, teach in context, and give a direct path to the key task. [NN/g, Designing Empty States](https://www.nngroup.com/articles/empty-state-interface-design/)
- Error messages should be specific, plain and say how to fix the problem. [NN/g, Error-Message Guidelines](https://www.nngroup.com/articles/error-message-guidelines/)
- Be opinionated and design for a specific user. Treat the spec as the baseline, not the finish line. [Karri Saarinen (Linear), 10 rules for crafting products](https://www.figma.com/blog/karri-saarinens-10-rules-for-crafting-products-that-stand-out/)
