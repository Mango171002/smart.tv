import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** A12 / A13 (security report D13-003/004/005/010): workflow hardening (text checks, no YAML dependency). */
const DIR = '.github/workflows';
const raw = (f: string) => readFileSync(`${DIR}/${f}`, 'utf8');
const FILES = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f));

/** Steps of a workflow as text blocks (from one « - name: / - uses: / - run: » at 6 spaces to the next). */
function stepBlocks(text: string): string[] {
  return text.split(/\n(?= {6}- )/).slice(1).map((b) => b.split(/\n(?= {2}[\w-]+:)/)[0]!);
}

describe('third-party actions are pinned by full commit SHA', () => {
  it.each(FILES)('%s', (f) => {
    const uses = [...raw(f).matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map((m) => m[1]!);
    for (const u of uses) if (!u.startsWith('./')) expect(u, `${f}: ${u}`).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
  });
});

describe('Cloudflare token only on the steps that need it (D13-004)', () => {
  for (const f of ['deploy-cloudflare.yml', 'deploy-staging.yml']) {
    it(f, () => {
      const text = raw(f);
      // Never exported to the following steps.
      expect(text).not.toMatch(/CLOUDFLARE_API_TOKEN=[^\n]*>>\s*"?\$GITHUB_ENV/);
      // Not in the job-level env (only CLOUDFLARE_ACCOUNT_ID there).
      expect(text).not.toMatch(/^ {4}env:\n(?: {6}[^\n]*\n)*? {6}CLOUDFLARE_API_TOKEN/m);
      const blocks = stepBlocks(text);
      expect(blocks.length).toBeGreaterThan(5);
      for (const b of blocks) {
        const hasToken = /RAW_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/.test(b);
        const callsCloudflare = /npx opennextjs-cloudflare (?:deploy|upload)|npx wrangler|api\.cloudflare\.com/.test(b);
        if (callsCloudflare) expect(hasToken, b.split('\n')[0]).toBe(true);
        if (/run: npm (ci|test)|lighthouse|indexnow\.mjs/.test(b) && !callsCloudflare) expect(hasToken, b.split('\n')[0]).toBe(false);
      }
      expect(text).toMatch(/- run: npm ci --ignore-scripts\n/);
      expect(text).not.toMatch(/- run: npm ci\n/);
    });
  }
});

describe('production deploy waits for the full CI (D13-005); environments; triggers unchanged', () => {
  it('deploy-cloudflare.yml: job « ci » (reusable ci.yml) is required by « deploy » (environment production)', () => {
    const text = raw('deploy-cloudflare.yml');
    expect(text).toMatch(/\n {2}ci:\n(?: {4}#[^\n]*\n)* {4}uses: \.\/\.github\/workflows\/ci\.yml\n/);
    expect(text).toMatch(/\n {2}deploy:\n {4}needs: ci\n(?: {4}#[^\n]*\n)* {4}if: github\.ref == 'refs\/heads\/claude\/intelligent-shannon-uwa4fi'\n {4}runs-on: ubuntu-latest\n {4}environment: production\n/);
    // « main » removed (it does not exist: anyone with write access could create it and deploy).
    expect(text).toMatch(/\non:\n {2}workflow_dispatch:\n {2}push:\n {4}branches: \['claude\/intelligent-shannon-uwa4fi'\]\n\n/);
    expect(raw('ci.yml')).toMatch(/\non:\n {2}push:\n {4}branches: \['\*\*'\]\n {2}pull_request:\n(?: {2}#[^\n]*\n)* {2}workflow_call:\n\n/);
  });
  it('deploy-staging.yml: full CI first, environment staging, branch guard, trigger unchanged', () => {
    const text = raw('deploy-staging.yml');
    expect(text).toMatch(/\n {2}ci:\n(?: {4}#[^\n]*\n)* {4}uses: \.\/\.github\/workflows\/ci\.yml\n/);
    expect(text).toMatch(/\n {2}staging:\n {4}needs: ci\n {4}if: github\.ref == 'refs\/heads\/claude\/staging-deploy'\n {4}runs-on: ubuntu-latest\n {4}environment: staging\n/);
    expect(text).toMatch(/\non:\n {2}push:\n {4}branches: \['claude\/staging-deploy'\]\n\n/);
  });
});

describe('monitor.yml prints only « healthy » and the failing check names (A12, D13-010)', () => {
  it('no raw dump of the monitor JSON', () => {
    const text = raw('monitor.yml');
    expect(text).not.toMatch(/cat result\.json/);
    expect(text).toMatch(/jq -r '"healthy: [^\n]*select\(\.ok != true\) \| "failing: \\\(\.name\)"\)' result\.json/);
    expect(text).not.toMatch(/result\.json[^\n]*\.detail|\.detail[^\n]*result\.json/);
  });
});

describe('Cloudflare token check accepts account-owned and user tokens', () => {
  it.each(['deploy-cloudflare.yml', 'deploy-staging.yml'])('%s verifies on the account endpoint, then the user endpoint', (f) => {
    const text = raw(f);
    const account = text.indexOf('/accounts/$CLOUDFLARE_ACCOUNT_ID/tokens/verify');
    expect(account).toBeGreaterThan(0);
    expect(text.indexOf('/user/tokens/verify')).toBeGreaterThan(account);
    expect(text).not.toMatch(/verify\.json/);
  });
});

describe('staging fail-safe needs only « Edit » on sygma-staging (no Worker deletion)', () => {
  it('locks staging with a one-file Worker instead of deleting it', () => {
    const text = raw('deploy-staging.yml');
    expect(text).not.toMatch(/wrangler delete/);
    expect(text).toMatch(/npx wrangler versions upload --config wrangler\.staging-lockdown\.jsonc/);
    expect(text).toMatch(/npx wrangler versions deploy "\$LOCK_ID@100%" --config wrangler\.staging-lockdown\.jsonc --yes/);
    const cfg = readFileSync('wrangler.staging-lockdown.jsonc', 'utf8');
    expect(cfg).toMatch(/"name": "sygma-staging"/);
    expect(cfg).not.toMatch(/iptv-international|sygmatv\.com", "custom_domain"|"vars"|"assets"/);
    expect(cfg).toMatch(/"pattern": "staging\.sygmatv\.com\/\*", "zone_name": "sygmatv\.com"/);
    expect(readFileSync('scripts/staging-lockdown/worker.mjs', 'utf8')).toMatch(/status: 503/);
  });
});

describe('monitor.yml runs in its own environment (its secrets can leave the repository secrets)', () => {
  it('job « check »: environment monitor', () => {
    expect(raw('monitor.yml')).toMatch(/\n {2}check:\n {4}runs-on: ubuntu-latest\n(?: {4}#[^\n]*\n)* {4}environment: monitor\n/);
  });
});

describe('no workflow job uses a deployment secret outside an environment', () => {
  it.each(FILES)('%s', (f) => {
    const jobs = raw(f).split(/\n(?= {2}[\w-]+:\n)/).slice(1);
    for (const j of jobs) if (/secrets\./.test(j)) expect(j, `${f}: ${j.split('\n')[0]}`).toMatch(/\n {4}environment: \w+/);
  });
});

describe('staging deploys in two steps (versions upload + versions deploy): routes, domains and crons never touched', () => {
  it('deploy-staging.yml', () => {
    const steps = raw('deploy-staging.yml').split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
    expect(steps).not.toMatch(/wrangler deploy|opennextjs-cloudflare deploy|wrangler triggers|wrangler delete/);
    expect(steps).toMatch(/npx opennextjs-cloudflare upload --config wrangler\.staging\.jsonc "--tag=stg-\$\{GITHUB_SHA::12\}-\$\{GITHUB_RUN_ID\}"/);
    expect(steps).toMatch(/npx wrangler versions deploy "\$VERSION_ID@100%" --config wrangler\.staging\.jsonc --yes/);
    // No version ID → nothing activated; a failed upload fails the step (pipefail before every « | tee »).
    expect(steps).toMatch(/\[ -n "\$VERSION_ID" \] \|\| \{ echo "::error::[^\n]*"; exit 1; \}/);
    for (const block of steps.split(/\n(?= {6}- )/)) if (/\| tee/.test(block)) expect(block).toMatch(/set -o pipefail/);
  });
});

describe('Lighthouse audit (NO_NAVSTART fix, 02/12/2026): same quality gate, pinned browser, tool errors only retried', () => {
  const script = readFileSync('scripts/lighthouse-audit.sh', 'utf8');
  it('thresholds and median of 3 runs unchanged', () => {
    expect(script).toContain("const min = { performance: p === 'mobile' ? 80 : 90, accessibility: 90, 'best-practices': 90 };");
    expect(script).toContain('const r = runs[1]; // median performance run');
    expect(script).toMatch(/for i in 1 2 3; do/);
    expect(script).toContain('process.exitCode = 1');
  });
  it("browser pinned to Playwright's Chromium; only a run without scores (runtimeError) is retried, at most twice", () => {
    expect(script).toContain("require('playwright').chromium.executablePath()");
    expect(script).toMatch(/!r\.runtimeError && \['performance', 'accessibility', 'best-practices'\]\.every/);
    expect(script).toMatch(/for attempt in 1 2 3; do/);
    expect(script).toContain('LIGHTHOUSE_VERSION=13.6.0');
  });
  it('the deploy and the audit-only workflow run the same script; the deploy step can still fail', () => {
    const deploy = raw('deploy-cloudflare.yml');
    const step = deploy.slice(deploy.indexOf('- name: Lighthouse audit'), deploy.indexOf('- name: IndexNow — notify'));
    expect(step).toContain('bash scripts/lighthouse-audit.sh https://sygmatv.com/');
    expect(step).not.toMatch(/continue-on-error/);
    expect(raw('lighthouse.yml')).toContain('bash scripts/lighthouse-audit.sh https://sygmatv.com/');
    expect(raw('lighthouse.yml')).not.toMatch(/secrets\./);
  });
});
