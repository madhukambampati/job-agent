# Job Agent web app

This Vite and Convex app is the Shipper export of Job Agent.

From this directory, run `bun install --frozen-lockfile`, then `bunx convex dev` to connect the Convex backend. Set `VITE_CONVEX_URL` to your deployment URL and `VITE_CONVEX_SITE_URL` to its HTTP actions URL in `.env.local`. Configure `SITE_URL` and `BETTER_AUTH_SECRET` on the Convex deployment for authentication. Then run `bun run dev`. Use `bun run build` for a production build.

The optional **Write with AI** action uses the existing Shipper AI integration and requires `SHIPPER_AI_URL` and `SHIPPER_AI_TOKEN` on the Convex deployment. The standard drafts use the uploaded résumé.

Review the draft and prepared answers, then submit directly on the employer’s site. Return to the review screen and click **I submitted · Mark as applied** to update the tracker.

## Public test site

The [public test site](https://madhukambampati.github.io/job-agent/) runs in the browser with sample listings. It does not require an account. Build it with `bun run build --base=/job-agent/` without Convex environment variables. The contents of `dist/` are published under `job-agent/` in the GitHub Pages repository.
