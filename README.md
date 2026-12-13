# IndexGuard Release Gate (GitHub Action)

Zero-dependency Node 20 GitHub Action that checks production URLs right after a deploy and fails CI if a release ships:

- Accidental `noindex` (`X-Robots-Tag`, `<meta name="robots">`, or `<meta name="googlebot">`)
- `robots.txt` `Disallow: /` regressions for `Googlebot` (and optionally AI crawlers `OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`)
- Non-2xx HTTP status codes or redirect loops
- Staging host leaks (`staging.*`, `.vercel.app`, `.pages.dev`, `.netlify.app`) in redirects or `<link rel="canonical">`

**Scope note:** [IndexGuard](https://indexguard.packpasseu.com/?utm_source=github-marketplace) inspects raw server-delivered HTTP headers, the first 64 KB of HTML `<head>`, `robots.txt`, `sitemap.xml`, and `llms.txt`. It does not execute client-side JavaScript.

## Usage

Works standalone against the free public endpoint (up to 30 checks/hour per IP, no key required) or with a paid IndexGuard CI API key (`ig_ci_...`, 200 calls/day on Pro & 6-Month Founder Pass, 1,000 calls/day on Agency — see [plans](https://indexguard.packpasseu.com/?utm_source=github-marketplace#pricing)):

```yaml
name: IndexGuard release gate
on:
  deployment_status:
  workflow_dispatch:

jobs:
  check-indexability:
    if: github.event_name == 'workflow_dispatch' || github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    steps:
      - name: Check production URLs
        uses: MikolajGolowski/indexguard-action@v1
        with:
          urls: |
            https://example.com/
            https://example.com/pricing
          # Optional: omit to use the free endpoint (30 checks/hr/IP)
          api_key: ${{ secrets.INDEXGUARD_CI_KEY }}
          fail_on_staging_leak: "true"
          fail_on_ai_bot_block: "false"
```

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `urls` | Yes | — | Newline- or comma-separated list of public URLs to inspect |
| `api_key` | No | `""` | Paid `ig_ci_...` key for authenticated `POST /v1/ci-check` |
| `endpoint` | No | `https://indexguard.packpasseu.com` | Base IndexGuard API URL |
| `fail_on_warning` | No | `"false"` | Fail build on warning verdicts (e.g., cross-domain canonical) |
| `fail_on_staging_leak` | No | `"true"` | Fail build if canonical or redirects leak a staging host |
| `fail_on_ai_bot_block` | No | `"false"` | Fail build if AI crawlers (`OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`) are blocked in `robots.txt` |

## Outputs

| Output | Description |
|---|---|
| `passed` | `"true"` if all checked URLs passed the gate, otherwise `"false"` |
| `checked_count` | Number of URLs inspected |
| `failed_count` | Number of URLs that failed the gate |

## Continuous Monitoring

For 24/7 scheduled checks between deploys (hourly on the $29 one-time 6-Month Founder Pass or $15/mo Pro; every 15 minutes on $39/mo Agency) with Slack, Discord, Microsoft Teams, HMAC-SHA256 webhook, and private Atom/RSS diff alerts, see [indexguard.packpasseu.com](https://indexguard.packpasseu.com/?utm_source=github-marketplace).

## Operator & Support

Maintained by **techrelis Sp. z o.o.** (`ul. Wincentego Pola 10/7, 38-200 Jasło, Polska` · KRS `0001170930` · NIP `6852359083` · REGON `541619338`).
Support & security contact: `mikolaj@techrelis.com` · Website: [https://indexguard.packpasseu.com](https://indexguard.packpasseu.com/?utm_source=github-marketplace)

## License

MIT — see [LICENSE](./LICENSE).
