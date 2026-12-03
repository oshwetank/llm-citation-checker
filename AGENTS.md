# Instructions for every agent and coding tool

1. **Read `HANDOFF.md` first**: Current state, Rules that are in force, Open problems, the latest change-log entries.
2. **Update `HANDOFF.md` in the same commit as every change**, however small. Follow "How to update this file" at its top. CI fails otherwise (`scripts/check-handoff.mjs`).
3. Report only what you checked. Say what you did not run.
4. Write as if this repository were public. Never commit client, competitor or campaign names from real runs, prompts, answers, emails, keys, or `src/lib/cloudConfig.js`.
5. `git fetch` and compare with `master` before you start and before you build.
6. Every fix has a test that fails on the old code, listed in `.github/workflows/tests.yml`.
7. Commit, push, merge and force-push only when the owner asks.
8. Show a mockup before a UI change the owner hasn't asked for exactly.

Once per clone: `git config core.hooksPath .githooks`.
