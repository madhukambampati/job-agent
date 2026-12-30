# Optional GitHub verification for the site owner

This integration is disabled by default. The owner can keep the existing private invitation flow. Public job search, local preparation, Tracker and Profile require no account. Only the owner can authorize the private application service.

## After explicit approval

1. Verify the deployment hostname and the owner's numeric GitHub user ID through the owner's trusted account. Register a dedicated [GitHub OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app) with the production site as its homepage and the exact HTTPS callback path `/cloud/owner/callback` on that same origin. Leave device flow disabled. Use a separate OAuth App for any isolated nonproduction verification. Never entrust the production secret to a preview or a pull request.
2. In the existing production Worker, save all four runtime settings below as separate **secrets**. The repository uses `wrangler deploy` without `--keep-vars`, so a later deployment can remove dashboard plaintext variables. Verify the binding names after deployment without revealing their values. Never put credentials, account identifiers or sign-in links in the repository, build logs, Vite variables or chat.
3. Check the logging policy before enabling this route. Exclude OAuth callback query strings, cookies, authorization headers and provider responses from logs, tracing and analytics. GitHub returns a short-lived authorization code and state in the standard browser redirect. Hosting and identity providers handle request metadata under their respective policies.
4. Set only the public UI flag below in the production build. Production deployment requires separate owner approval. If the flag is absent, there is no sign-in button. Removing the Worker client secret disables the sign-in endpoints, including when an old UI is cached.
5. With the owner's permission, open **Profile → Site owner settings** on a trusted browser. Choose **Sign in with GitHub**, check the app and account on GitHub, then return to Profile. Verify the correct approved contact details and resume before applying. Authentication itself never saves a resume to the cloud, turns on Auto-apply or submits a job.

| Setting | Location | Purpose |
| --- | --- | --- |
| `OWNER_ORIGIN` | Worker secret | Exact production HTTPS origin without a trailing slash or path |
| `OWNER_GITHUB_ID` | Worker secret | Positive numeric GitHub account ID as a decimal string, independent of login or email |
| `OWNER_GITHUB_CLIENT_ID` | Worker secret | Dedicated OAuth App client ID |
| `OWNER_GITHUB_CLIENT_SECRET` | Worker secret | Dedicated OAuth App client secret |
| `VITE_OWNER_SIGN_IN` | Website build | Set to `true` only after the owner approves and configures the Worker |

## Using a verified browser

1. Select the original PDF or DOCX up to 1 MB in Profile. Review your contact details and any optional answers. A saved text version alone cannot be uploaded to an employer.
2. Check the permission to submit when you tap and choose **Save profile & enable Apply**. That single save keeps your approved file and default resume in this browser. It starts no application and leaves scheduled Auto-apply alone.
3. On an eligible Greenhouse or Ashby job tap **Apply**. You can undo during the first ten seconds. Check Tracker for confirmation or any questions. An employer block or missing required answer can still interrupt submission. A bookmarked posting must still be current and receive your explicit tap after setup.

## Control and limits

- Only a deliberate same-origin action on Profile or Apply starts sign-in. The Worker uses [GitHub's web application flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#web-application-flow) with a random state, S256 PKCE, a five-minute browser proof and no requested scopes. GitHub sees the OAuth request and the account the owner selects. The server checks only the exact numeric ID from the authenticated `/user` response. It discards the response and access token. It never requests resume content, screening answers, email permissions or repository permissions. The owner can revoke the OAuth grant in GitHub settings.
- The redirect returns to Profile with a success or failure fragment. The fragment confers no privileges. An HTTPS-only, host-only, HttpOnly cookie binds the state to this browser. On success a separate one-use grant replaces it for 60 seconds. Keep cookies and session storage enabled and complete setup only on a personal device. With an edited Profile or a selected original, sign-in opens a separate tab with its opener disconnected. Leave the original tab open. The draft remains there, and the existing device storage listener unlocks that tab on success. If a pop-up is blocked the draft stays put. On an empty Profile or from Apply the verification returns to Profile in the same tab.
- Worker storage holds rate timestamps and bounded hashes. Expired proofs cannot be used and are pruned on subsequent successful writes. The shared limit is 20 starts per rolling hour. An exhausted quota blocks new sign-ins until the window rolls forward. Connected devices keep working. This uses existing Worker and Durable Object quotas. There is no new paid service or scheduled work.
- A successful verification creates an ordinary paired device subject to the existing five-device limit. The device key remains in that browser's local storage. Disabling OAuth or revoking the GitHub grant prevents use of those credentials but does not revoke issued device keys, cancel work or disable other pairing methods. Revoking an existing device requires the separate authenticated device removal operation. Clearing local storage alone can leave a device slot occupied.
- Local tests use only a mocked provider. Real OAuth configuration, GitHub redirects, the owner's device and Cloudflare hosting still require an owner-authorized end-to-end check. Do not test by submitting to an employer.

## Local verification

Run `npm test` for the isolated provider and profile checks. The production build omits the sign-in control by default. To test the alternate UI with **no live OAuth app, account, network provider or credentials**, build a temporary bundle in a new directory. The browser test intercepts all destinations, including the identity provider and the synthetic employer. Use the Chromium path for your machine.

```sh
owner_build="$(mktemp -d)"
VITE_OWNER_SIGN_IN=true node_modules/.bin/vite build --outDir "$owner_build"
CAREERKIT_CHROMIUM=/usr/bin/chromium OWNER_TEST_BUILD="$owner_build" node scripts/owner-login-smoke.mjs
```

The test checks failed identity, a blocked new tab, preserving a draft across verification, deliberate one-save consent, a second clean-browser sign-in and exactly one synthetic Greenhouse submission. The website closes while the local Worker finishes. The test opens Tracker and checks the receipt. Run `node scripts/one-tap-smoke.mjs` against the normal `npm run build` output for the private invitation fallback, Ashby questions, history and scheduled controls.
