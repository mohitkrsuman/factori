# Factori

Local shop, pull-request reviewer, and dashboard. Node 22 is required. Google Chrome is required for the Lighthouse pass.

## Install

```bash
npm ci --prefix store
npm ci --prefix reviewer
npm ci --prefix dashboard
python3 -m venv reviewer/.venv
reviewer/.venv/bin/pip install semgrep
```

## Store

```bash
npm run store
```

The shop listens on http://127.0.0.1:3000. `PORT` changes the port. `SHOP_DB` changes the SQLite file. The admin password on `main` is `demo-admin`.

## Reviewer

Review one branch against `main`:

```bash
npm run review -- pr/flash-sale
```

Review both local branches:

```bash
npm run review:all
```

`REVIEW_BASE` overrides the base ref. `REVIEW_HEAD` overrides the branch argument. `REVIEW_OUTPUT` sets the JSON path. `SEMGREP_BIN` overrides the Semgrep binary. The runner looks in `reviewer/.venv/bin/semgrep` first.

## Reviews

A local run writes `reviews/pr-flash-sale.json` or `reviews/pr-banner-copy.json`.

Post that JSON as a GitHub pull request review:

```bash
GITHUB_TOKEN=... GITHUB_REPOSITORY=mohitkrsuman/factori PR_NUMBER=1 REVIEW_HEAD=<head-sha> \
  node reviewer/publish.js reviews/pr-flash-sale.json
```

On GitHub, opening or updating a pull request runs `.github/workflows/review.yml`, which does the same review and posts the comments.

## Dashboard

Start the API and the UI in two terminals:

```bash
npm run api
```

```bash
npm run dashboard
```

The UI is http://127.0.0.1:5173/. It proxies `/api` to the API on http://127.0.0.1:8787. The API reads open pull requests from `mohitkrsuman/factori`. Set `GITHUB_REPOSITORY` for another repo, and `GITHUB_TOKEN` to raise the GitHub rate limit.
