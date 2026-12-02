#!/usr/bin/env bash
# Lighthouse audit of a live URL — used by the production deploy (deploy-cloudflare.yml) and by the audit-only
# workflow (lighthouse.yml). Usage: bash scripts/lighthouse-audit.sh https://sygmatv.com/ [output-dir]
#
# 3 VALID runs per profile (mobile, desktop); the median performance run is kept; thresholds unchanged:
# performance ≥ 80 mobile / ≥ 90 desktop, accessibility ≥ 90, best practices ≥ 90. Exit code 1 if a score is below.
#
# Root cause of the NO_NAVSTART failures (02/12/2026): Lighthouse used the GitHub runner image's own Chrome, whose
# version changes with the image (ubuntu-26.04 20261116 → 20261122); with the new browser some page loads were
# traced without their navigationStart event, Lighthouse then produced NO score (runtimeError NO_NAVSTART) and
# `bash -e` stopped the whole step. Fix:
#   1. the browser is pinned: Playwright's Chromium, whose version is locked by package-lock.json;
#   2. a run that produced no score (Lighthouse runtimeError) is retried, at most twice. A run that produced scores is
#      NEVER retried or discarded, whatever its scores: the quality gate is unchanged.
set -uo pipefail

URL="${1:?usage: lighthouse-audit.sh <url> [output-dir]}"
OUT="${2:-.}"
LIGHTHOUSE_VERSION=13.6.0
mkdir -p "$OUT"

if [ -z "${CHROME_PATH:-}" ]; then
  CHROME_PATH="$(node -e "process.stdout.write(require('playwright').chromium.executablePath())")"
fi
export CHROME_PATH
[ -x "$CHROME_PATH" ] || { echo "::error::Browser not found at $CHROME_PATH (run: npx playwright install --with-deps chromium)."; exit 1; }
[ -x node_modules/.bin/lighthouse ] || npm i --no-save "lighthouse@$LIGHTHOUSE_VERSION" >/dev/null 2>&1
echo "Browser: $("$CHROME_PATH" --version 2>/dev/null) · Lighthouse $(npx lighthouse --version)" >&2

# 0 = the report holds scores; 1 = missing report or Lighthouse runtime error (no score).
valid_report() {
  node -e "
    const r = JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8'));
    const ok = !r.runtimeError && ['performance', 'accessibility', 'best-practices'].every((k) => typeof r.categories?.[k]?.score === 'number');
    if (!ok) console.error('  runtime error: ' + (r.runtimeError ? r.runtimeError.code : 'no score'));
    process.exit(ok ? 0 : 1);
  " "$1" 2>&1 >&2
}

for preset in mobile desktop; do
  extra=""; [ "$preset" = desktop ] && extra="--preset=desktop"
  for i in 1 2 3; do
    f="$OUT/lh-$preset-$i.json"
    ok=0
    for attempt in 1 2 3; do
      rm -f "$f"
      npx lighthouse "$URL" --quiet $extra --chrome-flags="--headless=new --no-sandbox" \
        --output=json --output-path="$f" >&2
      if [ -s "$f" ] && valid_report "$f"; then ok=1; break; fi
      echo "::warning::Lighthouse produced no score ($preset run $i, attempt $attempt/3): tool error, run again." >&2
      sleep 5
    done
    [ "$ok" = 1 ] || { echo "::error::Lighthouse could not produce a valid $preset run after 3 attempts."; exit 1; }
  done
done

OUT="$OUT" node - <<'NODE'
const fs = require('fs');
const out = process.env.OUT;
let failed = false;
console.log('Median of 3 valid runs per profile.\n');
console.log('| Profile | Performance | Accessibility | Best practices | SEO | LCP | CLS |');
console.log('|---|---|---|---|---|---|---|');
for (const p of ['mobile', 'desktop']) {
  const runs = [1, 2, 3].map((i) => JSON.parse(fs.readFileSync(`${out}/lh-${p}-${i}.json`, 'utf8')))
    .sort((a, b) => a.categories.performance.score - b.categories.performance.score);
  const r = runs[1]; // median performance run
  const s = (k) => Math.round(r.categories[k].score * 100);
  // GitHub runners are slower and noisier than real devices: mobile performance gate at 80.
  const min = { performance: p === 'mobile' ? 80 : 90, accessibility: 90, 'best-practices': 90 };
  for (const k of Object.keys(min)) if (s(k) < min[k]) failed = true;
  console.log(`| ${p} | ${s('performance')} | ${s('accessibility')} | ${s('best-practices')} | ${s('seo')} | ${r.audits['largest-contentful-paint'].displayValue} | ${r.audits['cumulative-layout-shift'].displayValue} |`);
}
if (failed) { console.log('\n**A score dropped below its threshold.**'); process.exitCode = 1; }
NODE
