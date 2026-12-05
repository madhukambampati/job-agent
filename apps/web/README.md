# Web app

The platform's static web app: the tool directory, the tools from `../../modules`, and the CareerKit job-search workspace at `/careers`. It has no backend. Everything runs in the browser, and personal data is stored only when the user opts in.

Run everything from the repository root (see the root README):
- `pnpm dev`
- `pnpm build`: the output goes to `apps/web/dist`.

Set `VITE_BRAND_NAME` to change the product name; it defaults to "Toolkit".

## Careers workspace
1. Upload a résumé.
2. Review the drafted answers. They are assembled on the device from fixed templates: there is no AI and nothing is uploaded.
3. Submit on the employer's own site.
4. Return to the review screen and click **I submitted · Mark as applied** to update the tracker.

Live listings are not available yet. Fictional sample listings can be shown for trying the workflow; they are off by default and labelled.

## Public test site
The [public test site](https://madhukambampati.github.io/job-agent/) still runs the earlier build. Redeploying it with this version needs the owner's approval: see D-009 and R5 in `docs/platform`.

To build for that path, run `pnpm --filter @platform/web build --base=/job-agent/`.
