import { expect, test } from "@playwright/test";
import { emptyToolPresentationConfiguration } from "../../shared/tool-presentation-config";
import { openEventSession } from "./support/host-events";

test("wrapped inline paths share their last line with punctuation and open the owning reader's file", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const emit = await openEventSession(
    page,
    "Inline file references",
    emptyToolPresentationConfiguration(),
    {},
  );
  const path = "tests/browser/fixtures/file-previews/document-images.md";
  emit({
    type: "message_end",
    message: {
      role: "assistant",
      content: "报告见 `" + path + "`。",
      timestamp: 1,
    },
  });
  const reference = page
    .getByRole("log")
    .getByRole("button", { name: path, exact: true });
  await expect(reference).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const layout = await reference.evaluate((el) => {
    const pathRange = document.createRange();
    pathRange.selectNodeContents(el.querySelector("code")!);
    const lines = [...pathRange.getClientRects()];
    const last = lines.at(-1)!;
    const punctuation = document.createRange();
    punctuation.setStart(el.nextSibling!, 0);
    punctuation.setEnd(el.nextSibling!, 1);
    const mark = punctuation.getBoundingClientRect();
    const center = mark.top + mark.height / 2;
    return {
      wrapped: lines.length > 1,
      sameLine: center >= last.top && center <= last.bottom,
    };
  });
  expect(layout).toEqual({ wrapped: true, sameLine: true });
  await reference.press("Enter");
  const pane = page.locator(".ctx");
  await expect(
    pane.getByRole("heading", { name: "Training report · image preview" }),
  ).toBeVisible();
  await pane
    .getByRole("button", { name: "./document.md", exact: true })
    .press("Space");
  await expect(
    pane.getByRole("heading", { name: "Observation log · Station 07" }),
  ).toBeVisible();
});
