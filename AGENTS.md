# AI Agent Instructions

This repository uses progressive disclosure documentation. Docs live under
`docs/ai/` in three levels.

This is a multi-platform sample: a React web app (`react/`) that integrates the
Agora RTC/RTM SDKs with the Trulience Avatar SDK, plus iOS (`ios/`) and Android
(`android/`) native hosts that embed the web build in a WebView and exchange
events with it across the native bridge.

## How to Load

1. Read [docs/ai/L0_repo_card.md](docs/ai/L0_repo_card.md) to identify the repo.
2. Load ALL 8 files in `docs/ai/L1/`. They are small — load all upfront.
3. Follow L2 deep-dive links only when L1 isn't detailed enough.

This repo does not declare a `Recipe Role`, so the recipe profile does not apply.

## Git Conventions

### Commit messages — conventional commits

- **Format:** `type: description` or `type(scope): description`
- **Types:** `feat:` (new feature), `fix:` (bug fix), `chore:` (maintenance, version bumps), `test:` (test additions/changes), `docs:` (documentation)
- **Scoped variant:** `feat(scope):`, `fix(scope):` — scopes here are usually a platform or area, e.g. `feat(react):`, `fix(ios):`, `fix(android):`, `feat(rtm):`
- **Lowercase after prefix** — `feat: add feature`, not `feat: Add feature`
- **Present tense** — "add feature", not "added feature"

### Branch names

- **Format:** `type/short-description` — lowercase, hyphen-separated
- **Types match commit types:** `feat/`, `fix/`, `chore/`, `test/`, `docs/`
- **Examples:** `feat/speaker-toggle`, `fix/keyboard-avatar-position`, `docs/progressive-disclosure`

### General rules

- **Repo-local `AGENTS.md` is the authoritative source for repo conventions.**
- **No AI tool names** — never mention claude, cursor, copilot, cody, aider, gemini, codex, chatgpt, or gpt-3/4 in commits, branches, or PRs
- **No Co-Authored-By trailers** — omit AI attribution lines
- **No --no-verify** — let git hooks run normally
- **No git config changes** — do not modify user.name or user.email

## Doc Commands

| Command       | When to use                                   |
| ------------- | --------------------------------------------- |
| generate docs | no `docs/ai/` directory exists yet            |
| update docs   | code changed since last `last_reviewed` date  |
| test docs     | verify docs give agents the right context     |
| fix docs      | close findings from a docs review or test run |

The progressive-disclosure workflow used to generate these docs lives in the
[AgoraIO-Community/ai-devkit](https://github.com/AgoraIO-Community/ai-devkit)
repo under `docs/workflows/progressive-disclosure-docs.md` and
`docs/standard/progressive-disclosure-standard.md`. Test results for this repo
are saved to [docs/ai/test-results.md](docs/ai/test-results.md).
