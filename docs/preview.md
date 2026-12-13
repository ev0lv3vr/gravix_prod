# Gravix preview setup

A Vercel preview without isolated services supports the public tools. It shows a notice before credential entry, keeps the analysis form editable and cannot load a checkout quote. Background API reads go to a local unavailable route. This is a limited review build. It cannot validate an authenticated release.

## Connect staging

1. Use a separate Supabase project or branch with synthetic accounts. Verify its project reference, schema and migration history. Bring the schema up to date, including migrations 015–019 in order. The SQL fixture in `database/tests` is only for an empty disposable database.
2. Deploy the FastAPI revision from the same commit to a dedicated staging service. Verify its database and token issuer point to that project. Keep provider credentials server-side. Use a test mailbox, Stripe sandbox prices and webhook secret, and disable deliveries to real people. Allow the exact preview origin in CORS and its `/auth/callback` URL in Supabase Auth. A stable branch alias can simplify the allowlists.
3. Set the following public values on the **Preview** environment for the intended Git branch and redeploy. Use HTTPS origins without paths. The app derives its own preview origin from Vercel. Confirm the actual deployment commit before testing.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Staging API origin |
| `NEXT_PUBLIC_SUPABASE_URL` | Staging project origin |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Staging publishable key or matching legacy anonymous JWT |

The build rejects known production addresses and incomplete settings. It cannot verify what database an unfamiliar API hostname uses. Confirm isolation at the service before attaching it. Keep `NEXT_PUBLIC_TEST_MODE` off for ordinary sign-in. Use test sessions only on isolated fixtures. Never enable a test token issuer on a service with live data or provider credentials.

## Separate Stripe environments

Use a dedicated Stripe sandbox for staging. Set `ENVIRONMENT=staging` in the staging API, use a sandbox key with the required permissions and register `/billing/webhook` on that API only. Check the destination in Stripe before sending events. Use a different signing secret for each endpoint. Production requires `ENVIRONMENT=production` or `prod` and a live key. The API verifies signatures and checks the event mode against both the key and environment before any entitlement changes.

Set distinct monthly USD prices for `STRIPE_PRICE_ID_PRO` and `STRIPE_PRICE_ID_QUALITY`. The legacy `STRIPE_PRICE_ID_TEAM` is for existing subscriptions. Without a separate Quality ID, the API hides its price and refuses new Quality checkouts. Do not copy IDs between sandbox and live mode.

## Verify the candidate

- Review the browser network log for unexpected production hosts. Submit a complete analysis, open the sign-in link and verify one result and one usage increment. Confirm cancelling sign-in keeps the form and consumes no quota.
- Check the active monthly USD price ID and amount for each paid offer in both the API and Stripe sandbox. Verify the signed webhook, access change, cancellation and failed payment before enabling billing.
- Check the independent report for the exact release commit, including PDF export and feedback. Keep a failed or missing result visible. A successful build alone is insufficient.

## Local browser tests

Use the frontend build and test environment in `.github/workflows/ci.yml`. The magic-link tests use the normal Supabase client, browser cookies and Next.js callback. A temporary test provider on loopback port 3200 checks the one-time code and PKCE verifier. Leave that port free during Playwright. API responses and delivery are simulated. These tests do not verify external email, a real project or a payment.

## Sign-in, saved work and AI readiness

- Open a saved history or investigation URL in a signed-out browser. Sign-in should appear on that URL. Cancel, reopen the prompt, and sign in with a temporary staging account that owns a saved record. Verify that an email link sent to an approved test inbox returns to the same record. For a PDF preview, check that the download uses the displayed document. Check a second account without access separately.
- The staging API uses `ENVIRONMENT=staging`. Leave `STAGING_AI_ENABLED` unset while verifying model access. No model key is needed for sign-in, stored reports, or billing. Keep a separate, budget-limited staging `ANTHROPIC_API_KEY` in the server environment. Never copy a CI credential into the app.
- An authenticated administrator can request `GET /health/ai`. It checks model metadata without a prompt. A successful response confirms model visibility only. The status field distinguishes missing credentials from an unavailable model. Ordinary accounts should receive an authorization error. Public uptime monitoring uses `GET /health`.
- The default `ANTHROPIC_MODEL` is `claude-sonnet-5-5`. Review any override against [Anthropic’s model lifecycle](https://platform.claude.com/docs/en/about-claude/model-deprecations). The previous default retired on November 30, 2026. Enable generation only with an approved provider spending limit and a controlled test audience. Confirm one synthetic specification, one analysis, usage accounting and the expected output before any production decision.
