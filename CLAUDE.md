# RigPoint Load Sheet

A static React and TypeScript PWA that works out the static load on one flown loudspeaker hang and prints an A4 Load Sheet. It is a safety-related tool: correctness and honest wording come before speed.

Read [docs/development.md](docs/development.md) before changing code. It holds the ground rules, the commands and the layout.

## Ground rules (short version)

- UK English everywhere.
- Kilograms only. No dynamic, derating or safety factors; the contingency is the only adjustment.
- Never invent equipment data. Weights and ratings come only from `data/spec-library.json`.
- `src/engine/` stays pure: no DOM, framework or storage code.
- Never edit the expected values in `fixtures/scenarios.json` to make a test pass.
- The small print in `src/print/small-print.ts` and `DISCLAIMER.md` is fixed text. Raise problems with the owner.
- No server, accounts, tracking or third-party network calls. Never loosen the Content Security Policy in `vite.config.ts`.
- Merging to `main` releases the live site. Work on a branch, open a pull request, and merge only when the owner says so.
- Do not rewrite git history.

## Checks before a pull request

```bash
npm run typecheck
npm run lint
npm test
npm run e2e        # needs the production build; see docs/development.md
```

The build runs the typecheck, so an unused import in an `e2e/` file stops the e2e web server from starting.

## Review personas

`.claude/agents/` holds 19 read-only review agents. [docs/personas.md](docs/personas.md) says which panel to use for each kind of change, for example `maths-verifier` and `head-rigger` for a calculation change, and `technical-writer` after changing the docs.

## Skills

These skills come from Claude Code plugins, so a session may not have all of them. Use them when they are available:

| When | Skill |
|---|---|
| A bug, a failing test or odd behaviour, before proposing a fix | `superpowers:systematic-debugging` |
| A new feature or bug fix in the engine, schema or files code: write the failing test first | `superpowers:test-driven-development` |
| Before saying work is done or opening a pull request: run the checks and read the output | `superpowers:verification-before-completion` |
| A larger feature: agree the design, then write a plan before coding | `superpowers:brainstorming`, then `superpowers:writing-plans` |
| Before opening a pull request | `code-review` |
| Changes to the CSP, the service worker, the share target, file opening or storage | `security-review` (or `claude-security:claude-security` for a full scan) |
| Seeing a change working in the real app | `run` |
| Docs and on-screen wording: plain UK English without AI-sounding phrasing | `humanizer:humanizer`, then the `technical-writer` persona |
| Interface wording: buttons, warnings, error messages | `design:ux-copy` |
| Keyboard, screen reader, contrast and traffic-light colour checks | `design:accessibility-review`, alongside the `accessibility-tester` persona |
| Acting on review comments, from bots or people | `superpowers:receiving-code-review` |
| Keeping this file up to date at the end of a session | `claude-md-management:revise-claude-md` |

Skills that conflict with the rules above lose. For example, `superpowers:finishing-a-development-branch` may offer to merge: never merge without the owner's go-ahead.
