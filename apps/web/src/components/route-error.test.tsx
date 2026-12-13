// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { NotFound, RouteError } from "./route-error";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let shouldThrow = true;
function Broken(): never | string {
  if (shouldThrow) throw new Error("Boom in tool");
  return "Recovered";
}

function setup(path: string) {
  const root = createRootRoute({ component: () => <div><nav>Site nav</nav><Outlet /></div> });
  const broken = createRoute({ getParentRoute: () => root, path: "/broken", component: Broken });
  const home = createRoute({ getParentRoute: () => root, path: "/", component: () => "Home" });
  return createRouter({
    routeTree: root.addChildren([home, broken]),
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFound,
  });
}

const flush = () => act(() => new Promise((r) => setTimeout(r, 30)));
let container: HTMLDivElement;
afterEach(() => container?.remove());

async function render(path: string) {
  container = document.createElement("div");
  document.body.append(container);
  const router = setup(path);
  await act(async () => createRoot(container).render(<RouterProvider router={router} />));
  await flush();
  return container;
}

test("a crashing page shows the error page inside the site, and Try again recovers", async () => {
  const origError = console.error;
  console.error = () => {};
  try {
    shouldThrow = true;
    const el = await render("/broken");
    expect(el.textContent).toContain("Site nav");
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Something went wrong on this page");
    expect(el.textContent).not.toContain("Boom in tool");
    shouldThrow = false;
    const retry = [...el.querySelectorAll("button")].find((b) => b.textContent === "Try again")!;
    await act(async () => retry.click());
    await flush();
    expect(el.textContent).toContain("Recovered");
  } finally {
    console.error = origError;
  }
});

test("an unknown address shows the not-found page", async () => {
  const el = await render("/no-such-page");
  expect(el.textContent).toContain("Page not found");
  expect(el.textContent).toContain("Site nav");
});
