import { techVisualLive } from "../../../apps/web/src/lib/products";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";

async function runCode(page: Page, code: string, scope = page.getByRole("region", { name: "Code playground" })) {
  await scope.getByLabel("JavaScript code").fill(code);
  await scope.getByRole("button", { name: "Run" }).click();
  return scope;
}

test.describe("Learning Academy and TechVisual", () => {
  test("TechVisual opens the original site by choice while the built-in labs stay local", async ({ page }) => {
    test.skip(!techVisualLive, "TechVisual is pending in this build.");
    const site = "https://techvisual.pages.dev/";
    const external = `a[href="${site}"][rel~="noreferrer"]`;
    await page.goto("/learn");
    await expect(page.locator(`#ac-labs ${external}`)).toBeVisible();
    await expect(page.locator('main a[href^="/techvisual/"]')).toHaveCount(3);
    await page.locator('main a[href="/techvisual/web-request"]').click();
    await expect(page).toHaveURL(/\/techvisual\/web-request$/);

    await expect(page.locator(`main ${external}`)).toBeVisible();
    await expect(page.locator('main a[href="/learn"]')).toBeVisible();
    await page.goto("/tools?q=techvisual");
    await expect(page.locator(`${external}[data-tool-result]`)).toBeVisible();
    await page.locator('main a[href="/techvisual"]').click();
    await expect(page.getByRole("list", { name: "Labs" })).toBeVisible();
    await expect(page.locator(`main ${external}`)).toBeVisible();
    await page.getByRole("button", { name: "Favourite", exact: true }).click();

    await page.goto("/");
    await expect(page.locator(`section[aria-labelledby="learning-paths-heading"] ${external}`)).toBeVisible();
    for (const id of ["fav-heading", "recent-heading"]) {
      await expect(page.locator(`section[aria-labelledby="${id}"] ${external}`)).toBeVisible();
    }
    await page.getByRole("combobox", { name: "Search tools", exact: true }).fill("TechVisual");
    await expect(page.locator(`${external}[data-live-result]`)).toBeVisible();
    await page.goto("/recent");
    await expect(page.locator(`main ${external}`)).toBeVisible();
    await page.goto("/my-data");
    await expect(page.locator(`main ${external}`).first()).toBeVisible();
  });

  test("pages load and pass accessibility checks", async ({ page }) => {
    test.setTimeout(90_000);
    for (const r of ["/learn", "/learn/how-the-web-works", "/learn/software-testing-fundamentals/partitions-and-boundaries", "/learning-resources", "/techvisual", "/techvisual/web-request", "/techvisual/load-balancing", "/techvisual/tokenization", "/code-playground"]) {
      if (!techVisualLive && r.startsWith("/techvisual")) continue;
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("sandbox runs code, but has no storage, network or parent access, and stops endless loops", async ({ page }) => {
    await page.goto("/code-playground");
    await page.evaluate(() => localStorage.setItem("secret", "s3cr3t"));
    let pg = await runCode(page, "console.log(1 + 2); console.log({ a: [1, 'x'] });");
    const out = pg.getByRole("log", { name: "Output" });
    await expect(pg.getByRole("status")).toHaveText("Finished.");
    await expect(out).toContainText("3");
    await expect(out).toContainText('{"a":[1,"x"]}');
    pg = await runCode(page, `
      try { console.log("ls:" + localStorage.getItem("secret")); } catch (e) { console.log("ls blocked"); }
      console.log("fetch:" + typeof fetch, "xhr:" + typeof XMLHttpRequest, "idb:" + typeof indexedDB, "ws:" + typeof WebSocket);
      try { console.log(parent.document.title); } catch (e) { console.log("parent blocked"); }
      try { eval("1"); console.log("eval ran"); } catch (e) { console.log("eval blocked"); }
    `);
    await expect(pg.getByRole("status")).toHaveText("Finished.");
    await expect(out).toContainText("ls blocked");
    await expect(out).toContainText("fetch:undefined xhr:undefined idb:undefined ws:undefined");
    await expect(out).toContainText("parent blocked");
    await expect(out).toContainText("eval blocked");
    await expect(out).not.toContainText("s3cr3t");
    pg = await runCode(page, "while (true) {}");
    await expect(pg.getByRole("status")).toContainText("Stopped after 3 seconds", { timeout: 8000 });
    pg = await runCode(page, "console.log('after the loop'); nope();");
    await expect(out).toContainText("after the loop");
    await expect(out).toContainText(/ReferenceError|nope is not defined/);
    await expect(out).toContainText("nope");
    await runCode(page, "throw new Error('Check this line');");
    await expect(out).toContainText("Check this line");
    await runCode(page, "console.log(6 * 7)");
    await expect(out).toHaveText("42");
    await expectAccessible(page);
  });

  test("a lesson exercise is checked against the expected output", async ({ page }) => {
    await page.goto("/learn/software-testing-fundamentals/partitions-and-boundaries");
    const ex = page.getByRole("region", { name: "Exercise playground" });
    await runCode(page, "function boundaryLengths(min, max) { return [min, max]; }\nconsole.log(boundaryLengths(3, 12).join(' '));\nconsole.log(boundaryLengths(1, 1).join(' '));", ex);
    await expect(ex.getByRole("status")).toHaveText("The output doesn't match the expected output yet.");
    await runCode(page, "function boundaryLengths(min, max) { return [min - 1, min, max, max + 1]; }\nconsole.log(boundaryLengths(3, 12).join(' '));\nconsole.log(boundaryLengths(1, 1).join(' '));", ex);
    await expect(ex.getByRole("status")).toHaveText("Correct: the output matches.");
  });

  test("progress survives navigation without saving, is lost on reload, and is kept when remembered", async ({ page }) => {
    await page.goto("/learn/how-the-web-works");
    await page.getByRole("link", { name: "Start the course" }).click();
    await expect(page).toHaveURL(/\/learn\/how-the-web-works\/urls-and-dns$/);
    await page.getByLabel("I've completed this lesson").check();
    await page.getByRole("button", { name: "Bookmark" }).click();
    await page.getByLabel(/Notes for this lesson/).fill("TTL = cache time");
    await page.getByRole("link", { name: /Connections: TCP, TLS and HTTP →/ }).click();
    await page.getByRole("link", { name: /How the Web Works/ }).first().click();
    await expect(page.getByText("1 of 6 lessons done")).toBeVisible();
    await page.reload();
    await expect(page.getByText("0 of 6 lessons done")).toBeVisible();
    await page.getByLabel(/Remember my progress/).check();
    await page.getByRole("link", { name: "URLs and DNS" }).click();
    await page.getByLabel("I've completed this lesson").check();
    await page.reload();
    await expect(page.getByLabel("I've completed this lesson")).toBeChecked();
    await page.goto("/learn");
    await expect(page.getByRole("list", { name: "Courses" }).getByText("1 of 6 lessons done")).toBeVisible();
    await page.getByLabel(/Remember my progress/).uncheck();
    expect(await page.evaluate(() => localStorage.getItem("learn.progress"))).toBeNull();
  });

  test("chapter quiz scoring, final assessment and a non-accredited completion record", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/learn/software-testing-fundamentals");
    // Complete every lesson through the lesson pages.
    for (const l of ["what-testing-is", "levels-and-types", "partitions-and-boundaries", "tables-and-states", "bug-reports", "automation"]) {
      await page.getByRole("link", { name: new RegExp(`^${{ "what-testing-is": "What testing is", "levels-and-types": "Test levels", "partitions-and-boundaries": "Equivalence partitions", "tables-and-states": "Decision tables", "bug-reports": "Writing bug reports", automation: "Automation and" }[l]}`) }).first().click();
      await page.getByLabel("I've completed this lesson").check();
      await page.getByRole("link", { name: "Software Testing Fundamentals" }).first().click();
    }
    await expect(page.getByText("6 of 6 lessons done")).toBeVisible();
    // Chapter 1 quiz: answer all with the first option, check, see a score.
    await page.getByText(/^Chapter quiz/).first().click();
    const q1 = page.getByRole("region", { name: "Chapter 1 quiz" });
    for (const fs of await q1.getByRole("group").all()) await fs.getByRole("radio").first().check();
    await q1.getByRole("button", { name: "Check answers" }).click();
    await expect(q1.getByRole("status")).toHaveText(/Score: \d of 4 \(\d+%\)/);
    // Final assessment with the right answers (from the course data order).
    await page.getByText("Take the final assessment", { exact: true }).click();
    const fin = page.getByRole("region", { name: "Final assessment" });
    const answers = [1, 1, 1, 3, 1, 1, 2, 3];
    const groups = fin.getByRole("group", { name: /^\d+\. / });
    await expect(groups).toHaveCount(answers.length);
    for (let i = 0; i < answers.length; i++) await groups.nth(i).getByRole("radio").nth(answers[i]).check();
    await fin.getByRole("button", { name: "Check answers" }).click();
    await expect(fin.getByRole("status")).toHaveText("Score: 8 of 8 (100%)");
    await page.getByLabel("Name to show on the record").fill("Test Learner");
    await page.getByRole("button", { name: "Create completion record" }).click();
    const cert = page.getByTestId("certificate");
    await expect(cert).toContainText("Test Learner");
    await expect(cert).toContainText("Software Testing Fundamentals");
    await expect(cert).toContainText("Not accredited");
    await expectAccessible(page);
  });

  test("notes download includes the course and the learner's notes", async ({ page }) => {
    await page.goto("/learn/how-the-web-works/urls-and-dns");
    await page.getByLabel(/Notes for this lesson/).fill("My DNS note");
    await page.getByRole("link", { name: "← Course overview" }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download notes (Markdown)" }).click()]);
    const text = await (await import("node:fs/promises")).readFile((await dl.path())!, "utf8");
    expect(text).toContain("# How the Web Works");
    expect(text).toContain("My DNS note");
  });

  test("web request lab: caching removes DNS hops, failures and recovery", async ({ page }) => {
    test.skip(!techVisualLive, "TechVisual is pending in this build.");
    await page.goto("/techvisual/web-request");
    const viz = page.getByRole("region", { name: "Web request visualisation" });
    await expect(viz.getByText(/Step 1 of 14:/)).toBeVisible();
    await page.getByLabel("Resolver already has the answer cached").check();
    await expect(viz.getByText(/Step 1 of 8:/)).toBeVisible();
    await page.getByLabel("Failure").selectOption("server-503");
    await page.getByLabel("Show recovery").check();
    for (let i = 0; i < 20; i++) { const next = viz.getByRole("button", { name: "Next step" }); if (await next.isDisabled()) break; await next.click(); }
    await expect(viz.getByText(/200 OK/).first()).toBeVisible();
    await expect(viz.getByText(/Simulation/)).toBeVisible();
    // Quiz score is recorded for the Academy dashboard.
    const quiz = page.getByRole("region", { name: /quiz$/ });
    for (const fs of await quiz.getByRole("group").all()) await fs.getByRole("radio").nth(1).check();
    await quiz.getByRole("button", { name: "Check answers" }).click();
    await expect(quiz.getByRole("status")).toContainText("Score:");
  });

  test("cluster lab: node failure, self-healing, and total outage", async ({ page }) => {
    test.skip(!techVisualLive, "TechVisual is pending in this build.");
    await page.goto("/techvisual/load-balancing");
    await expect(page.getByText(/not a real Kubernetes cluster/)).toBeVisible();
    await page.getByRole("button", { name: "Send 6 requests" }).click();
    await expect(page.getByText(/served 6 · failed 0/)).toBeVisible();
    await page.getByRole("button", { name: "Fail node-2" }).click();
    const events = page.getByRole("list", { name: "Events" });
    await expect(events).toContainText("node-2 failed");
    await expect(events).toContainText("Controller: 2 of 3 running");
    await page.getByRole("button", { name: "Send 6 requests" }).click();
    await expect(events).toContainText("passed its readiness check");
    await page.getByLabel("Controller running (self-healing)").uncheck();
    await page.getByRole("button", { name: "Fail node-1" }).click();
    await page.getByRole("button", { name: "Fail node-3" }).click();
    await page.getByRole("button", { name: "Send 6 requests" }).click();
    await expect(page.getByText(/failed 6/)).toBeVisible();
  });

  test("tokenizer lab: merges change the token count", async ({ page }) => {
    test.skip(!techVisualLive, "TechVisual is pending in this build.");
    await page.goto("/techvisual/tokenization");
    await page.getByLabel("Text to tokenize").fill("reading");
    const tokens = page.getByRole("list", { name: "Tokens" }).getByRole("listitem");
    await expect(tokens).toHaveCount(3);
    await page.getByLabel(/Merges learned/).fill("0");
    await expect(tokens).toHaveCount(7);
  });

  test("free learning resources are labelled by access and link out over https", async ({ page }) => {
    await page.goto("/learning-resources");
    const items = page.getByRole("list", { name: "Learning resources" }).getByRole("listitem");
    await page.getByLabel("Cost and access").selectOption("mixed");
    await expect(items).toHaveCount(3);
    for (const name of ["Microsoft Learn training", "AWS Skill Builder", "Cisco Networking Academy"]) {
      await expect(items.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    for (const a of await page.getByRole("list", { name: "Learning resources" }).getByRole("link").all()) await expect(a).toHaveAttribute("href", /^https:\/\//);
  });
});
