# FarmConnect — Automated QA & Testing Guide

## 1. Prerequisites
- Python virtual environment: `venv\Scripts\python.exe`
- Node.js dependencies in `farmconnect-frontend/`: `npm install`
- Playwright Chromium browser (already installed in `farmconnect-frontend/`): `npx playwright install chromium`

## 2. Test Runner Modes (`scripts/run-all-tests.ps1`)

| Command | What It Runs | Remote DB Writes? |
|---------|--------------|-------------------|
| `.\scripts\run-all-tests.ps1` | Backend compile + unit/mocked tests + Frontend `tsc` + `next build` + Playwright Chromium E2E | **No** |
| `.\scripts\run-all-tests.ps1 -Mode Backend` | Python `compileall` + `unittest` suites + static migration checks | **No** |
| `.\scripts\run-all-tests.ps1 -Mode Frontend` | `tsc --noEmit` + `next build` | **No** |
| `.\scripts\run-all-tests.ps1 -Mode Browser` | Playwright Chromium E2E (`farmconnect-frontend/e2e/*.spec.ts`) | **No (Mocked API/Auth)** |
| `.\scripts\run-all-tests.ps1 -Mode Staging` | `tests/test_staging_integration.py` (strictly gated by `tests/staging_guard.py`) | **Only on isolated staging** |
| `.\scripts\run-all-tests.ps1 -Mode All` | Default + Staging | **Only if staging guard passes** |

## 3. Reports & Failure Investigation
- Unified JSON report: `test-reports/summary.json`
- Unified HTML report: `test-reports/summary.html`
- Playwright HTML report: `farmconnect-frontend/playwright-report/index.html` (`npm run test:e2e:report`)
- Playwright failure screenshots, videos, and traces: `farmconnect-frontend/test-results/`

## 4. CI / GitHub Actions Readiness
Safe CI steps (requiring zero secrets):
1. `python -m compileall -q app`
2. `python -m unittest discover -s tests -p "test_farmconnect*.py" -v`
3. `python -m unittest tests/test_migrations_and_schema.py -v`
4. `cd farmconnect-frontend && npm ci && npm exec tsc -- --noEmit && npm run build && npx playwright test`
