# Review personas

A panel of reviewers for RigPoint Load Sheet, set up as Claude Code agents in `.claude/agents/`. Each one looks at the app from one person's point of view and writes a report. None of them change any files.

## How to use them

In Claude Code, in this project, ask for one by name. For example:

- "Ask the beginner-audio-tech to read the user guide and tell me what confused them."
- "Have the head-rigger and the maths-verifier check the engine after this change."
- "Run the crew-chief-on-site, venue-house-tech and production-manager on the printed Load Sheet, then have the product-manager rank what they found."

Each persona reads the code and docs; some can also run the tests. Their opinions are a starting point for your decisions. The rigging, engineering and safety personas are not a substitute for a competent person.

## The panel

The model and effort are set in each agent's file. The strongest model (Opus) goes to the personas whose findings bear on safety or correctness. Sonnet does most of the reviewing, and Haiku plays the beginner.

### People who use the app

| Persona | Who they are | Model | Effort | Use it to check |
|---|---|---|---|---|
| `beginner-audio-tech` | Sam, first-year sound tech, never done a load sheet | Haiku | Medium | Whether a newcomer understands the app and the guide, and cannot get a dangerous answer by mistake |
| `pro-audio-tech` | Alex, touring PA system tech, flies arrays every week | Sonnet | High | Real hangs, real kit, speed, and whether a pro would switch from their own spreadsheet |
| `crew-chief-on-site` | Jo, festival crew chief on a phone at 7 am with gloves on | Sonnet | Medium | Phones, offline use, saving on site, reading in poor light |
| `venue-house-tech` | Priya, venue technical manager who receives load sheets | Sonnet | Medium | Whether a venue would accept the printed sheet |
| `production-manager` | Chris, tour production manager who signs the paperwork | Sonnet | Medium | Approval, revisions, record keeping, several hangs per show |

### Rigging, engineering and safety

| Persona | Who they are | Model | Effort | Use it to check |
|---|---|---|---|---|
| `head-rigger` | Morgan, touring head rigger | Opus | High | Load paths, zone rules, body up and body down, warnings, anything that could mislead |
| `structural-engineer` | Dr Taylor, chartered structural engineer | Opus | High | Point loads, unfactored and design loads, units, rounding |
| `rigging-safety-assessor` | Rowan, live events health and safety adviser | Opus | High | Disclaimers, scope, sign-off, over-reliance on the printout |
| `spec-library-auditor` | Pat, rigging equipment inspector | Opus | High | The equipment list: consistency, sources, TBC items, library changes |

### Maths

| Persona | Who they are | Model | Effort | Use it to check |
|---|---|---|---|---|
| `maths-verifier` | Dr Okafor, applied mathematician | Opus | Extra high | The calculation by hand against the reference and the scenarios, rounding, edge cases, test gaps |

### Code

| Persona | Who they are | Model | Effort | Use it to check |
|---|---|---|---|---|
| `code-reviewer` | Sasha, senior TypeScript and React engineer | Opus | High | Bugs, untrusted file handling, the project's ground rules |
| `security-privacy-reviewer` | Kai, browser application security engineer | Opus | High | The Content Security Policy, show files, service worker, share target, dependencies, nothing leaving the device |
| `pwa-offline-specialist` | Robin, offline web app specialist | Sonnet | High | Installing, offline, the update prompt, file handlers, each browser and phone |
| `test-engineer` | Jordan, test engineer | Sonnet | High | What the tests really cover, gaps and flaky tests |

### Product and design

| Persona | Who they are | Model | Effort | Use it to check |
|---|---|---|---|---|
| `product-manager` | Ellis, product manager | Sonnet | High | The app against its goals and promises; merging other personas' reports into Now, Next and Later |
| `product-strategist` | Noor, product strategist | Sonnet | High | What to build next, adoption, keeping the equipment list current, risks to the product |
| `ux-designer` | Rory, interaction designer | Sonnet | Medium | The flow, layout, messages and errors on screen |
| `accessibility-tester` | Lee, accessibility specialist | Sonnet | Medium | WCAG 2.1 AA, keyboard and screen reader use, colour-blind traffic lights, gloves |
| `technical-writer` | Fran, UK technical writer | Sonnet | Medium | The docs and on-screen words: accurate, plain UK English, no padded writing |

## Suggested panels

| When | Who |
|---|---|
| Before merging a change to the calculation | `maths-verifier`, `head-rigger`, `structural-engineer`, `code-reviewer`, `test-engineer` |
| Before merging an equipment list change | `spec-library-auditor`, `head-rigger` |
| Before merging an interface change | `beginner-audio-tech`, `pro-audio-tech`, `crew-chief-on-site`, `ux-designer`, `accessibility-tester` |
| After changing the docs | `technical-writer`, `beginner-audio-tech` |
| A full review of the app | All of them, then `product-manager` to rank the results |

A full panel runs 19 reviews, several of them on the strongest model, so it takes a while and uses a fair amount of your Claude allowance. Pick the panel that fits the change.

## Rules every persona follows

- Read and report only; never edit files.
- Kilograms only. No added dynamic, derating or safety factors.
- Never invent equipment data, and never suggest changing the expected answers in `fixtures/scenarios.json`.
- The small print and disclaimer are fixed text: problems with them go to the owner as questions.
- Anything that touches safety is marked as such and listed first.
