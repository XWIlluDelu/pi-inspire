import { expect, test } from "@playwright/test";
import { openSettings, pairAndOpen } from "./support/navigation";

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test("phone settings show the category strip and reveal keyboard focus on smaller screens", async ({
  page,
}) => {
  await pairAndOpen(page);
  await openSettings(page);
  const nav = page.getByRole("navigation", { name: "Settings categories" });
  const category = (name: string) =>
    nav.getByRole("button", { name, exact: true });
  await page.evaluate(() => document.fonts.ready);
  const system = category("System");
  for (const width of [375, 430]) {
    await page.setViewportSize({ width, height: 812 });
    await expect(category("Display")).toBeInViewport({ ratio: 1 });
    await expect(system).toBeInViewport({ ratio: 1 });
  }

  await page.setViewportSize({ width: 320, height: 812 });
  const behavior = category("Behavior");
  await behavior.tap();
  await category("Adapters").press("Tab");
  await expect(system).toBeFocused();
  await expect(system).toBeInViewport({ ratio: 1 });
  await expect(behavior).toHaveAttribute("aria-current", "location");
  await system.press("Enter");
  await expect(system).toHaveAttribute("aria-current", "location");
});
