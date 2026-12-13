import { RESOURCES as Canada } from "../../../modules/newcomer-hub/src/directory";
import { UK, AUSTRALIA } from "../../../modules/newcomer-hub/src/countries";
import { RESOURCES as Students } from "../../../modules/student-tools/src/directory";
import { LEARN_RESOURCES as Learning } from "../../../modules/learning-academy/src/resources";
import { expect, test } from "./fixtures";

for (const [route,entries] of [
  ["student-resources",Students],["learning-resources",Learning],
  ["newcomer-uk",UK.resources],["newcomer-canada",Canada],["newcomer-australia",AUSTRALIA.resources],
] as const) test(route+" shows every registered resource with its own private outbound link",async({page})=>{
  await page.goto("/"+route);
  const items=page.locator("main li").filter({has:page.locator('a[href^="https://"]')});
  await expect(items.first()).toBeVisible();
  const cards=await items.evaluateAll(nodes=>nodes.map(n=>{
    const a=n.querySelector<HTMLAnchorElement>('a[href^="https://"]')!;
    return {name:n.textContent,link:a.href,rel:a.rel,target:a.target};
  }));
  for (const resource of entries) {
    const match=cards.find(c=>c.link===new URL(resource.url).href && c.name?.includes(resource.name));
    expect(match,resource.name).toBeDefined();
    expect(match!.target).toBe("_blank");
    expect(match!.rel.split(" ")).toContain("noreferrer");
  }
});
