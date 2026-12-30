# AGENTS.md — Repository Engineering Standards

## Stack & Commands

- Runtime: Node.js (ES Modules, `"type": "module"`)
- Test runner: `npm test` (runs `vitest run` non-interactively)

## Directory Ownership

- `src/`: Production source code (owned by **Coder** agent).
- `tests/`: Vitest unit tests (owned by **Test Writer** agent).
- `.agent-artifacts/`: Ephemeral run logs, plans, and reviews (gitignored).

## Coding Conventions

- Keep changes minimal and strictly scoped to the ticket and approved `plan.md`.
- No dead code, placeholder TODOs, or unrequested refactors.
- Validate inputs explicitly and throw clear errors (`TypeError`, `RangeError`, etc.).
- Export clean, named functions.

## Definition of Done

- `npm test` exits with code `0`.
- PR Approver returns `"verdict": "APPROVE"` with zero blocking issues.
