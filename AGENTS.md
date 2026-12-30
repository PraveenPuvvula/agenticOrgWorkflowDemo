# AGENTS.md — Node.js Engineering Standards

## Stack & Commands

- Bundler / Dev Server: Vite + React (`@vitejs/plugin-react`)
- Test runner: `npm test` (`vitest run`, jsdom environment, non-interactive)
- Build check: `npm run build` (`vite build`)

## File Ownership

- `src/`: Production code (owned by **Coder** sub-agent)
- `tests/`: Vitest unit/integration tests (owned by **Test Writer** sub-agent)
- `.agent-artifacts/`: Ephemeral plans, test logs, review JSON (gitignored)

## Rules

- Follow the approved `plan.md` strictly; no unrequested dependencies or refactors.
- Validate inputs and throw explicit errors (`TypeError`, `RangeError`).
- Keep business logic inside `src/services/` when stateful or I/O-backed.
