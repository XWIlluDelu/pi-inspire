import { mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { modelSettingsSnapshot } from "../web/fixtures/model-settings";
import { browserFixtureHome, createBrowserProject } from "./fixtures/workspace.mjs";
import {
  openFixtureSession,
  openSettings,
  pairedPage,
} from "./support/navigation";

const desktop = { width: 1280, height: 900 };
test.use({
  viewport: desktop,
  serviceWorkers: "block",
  reducedMotion: "reduce",
});

test.describe("touch model settings", () => {
  const viewport = { width: 320, height: 844 };
  test.use({ hasTouch: true });
  test("virtualized model browsing opens the selected declaration across resize", async ({
    page,
  }) => {
    const snapshot = modelSettingsSnapshot();
    snapshot.saved.defaultThinkingLevel = "xhigh";
    snapshot.models.push(
      ...Array.from({ length: 1_100 }, (_, index) => ({
        provider: "synthetic",
        id: `model-${index.toString().padStart(4, "0")}`,
        name: `Model ${index}`,
        reasoning: false,
      })),
    );
    snapshot.providers[0]!.models.push(
      { id: "same ", type: "embedding", name: "Embedding model" },
      {
        id: "same ",
        type: "chat",
        name: "Chat model",
        contextWindow: 0,
        maxTokens: 0.5,
      },
    );
    await page.route(/\/api\/model-settings\?/, (route) =>
      route.fulfill({ json: snapshot }),
    );
    await page.route("**/api/model-settings/config?**", (route) =>
      route.fulfill({ json: { saved: true, snapshot } }),
    );
    const target = snapshot.models.at(-1)!;
    await pairedPage(page);
    await openFixtureSession(
      page,
      /Review extension event lifecycle/,
      "fixture-history",
    );
    await page.setViewportSize(viewport);
    await openSettings(page);
    const settings = page.getByRole("dialog", {
      name: "Settings",
      exact: true,
    });
    await settings.getByRole("button", { name: "Models", exact: true }).click();
    const list = settings.getByRole("grid", { name: "Available models" });
    await expect(list).toBeAttached();
    await page.setViewportSize(desktop);
    const search = settings.getByRole("combobox", {
      name: "Search available models",
    });
    await expect(list.getByRole("row").first()).toBeVisible();
    await search.fill(`${target.provider}/${target.id}`);
    const matching = list.getByRole("row", {
      name: new RegExp(target.name!),
    });
    await expect(matching).toBeVisible();
    await expect(matching.getByRole("radio")).toBeEnabled();
    await settings.getByLabel("Custom provider declarations").click();
    await page.setViewportSize(viewport);
    const editor = settings.getByRole("region", {
      name: "Edit model",
      exact: true,
    });
    const back = editor.getByRole("button", { name: "Back to models" });
    const provider = settings.getByRole("region", {
      name: "Custom provider custom",
      exact: true,
    });
    await provider
      .getByText(`Models (${snapshot.providers[0]!.models.length})`, {
        exact: true,
      })
      .click();
    const editModel = (label: string) =>
      provider
        .getByRole("button", {
          name: `Edit declared model ${label}`,
          exact: true,
        })
        .click();
    await editModel("custom/same (embedding)");
    await editor.getByLabel("Display name").fill("Unsaved embedding edit");
    await back.click();
    await editModel("custom/same");
    await expect(editor.getByLabel("Display name")).toHaveValue("Chat model");
    const edited = page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === "/api/model-settings/config",
    );
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    expect((await edited).postDataJSON().edit).toEqual({
      kind: "model",
      provider: "custom",
      originalId: "same ",
      originalType: "chat",
      values: { id: "same " },
    });
  });
});

test("New model settings save native declarations and defaults for the prospective owner", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const target = await realpath(await createBrowserProject("model-settings-"));
  const agent = join(browserFixtureHome, "agent");
  const configuration = join(agent, "models.json");
  const preferences = join(agent, "settings.json");
  const original = await readFile(preferences);
  const originalConfig = await readFile(configuration).catch((error) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  const savedPreferences = async () =>
    JSON.parse(await readFile(preferences, "utf8"));
  let modelChanges = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/control/model") modelChanges++;
  });
  try {
    await mkdir(join(target, ".pi"));
    await writeFile(
      join(target, ".pi/settings.json"),
      '{"defaultProvider":"workbench","defaultModel":"secondary","defaultThinkingLevel":"low"}',
    );
    await writeFile(
      preferences,
      JSON.stringify({
        ...JSON.parse(original.toString("utf8")),
        defaultProvider: "missing",
      }),
    );
    await pairedPage(page);
    await page.getByRole("textbox", { name: "Project directory" }).fill(target);
    const draft = page.getByRole("textbox", {
      name: "First message",
      exact: true,
    });
    const text = "Keep this unfinished draft while managing models";
    await draft.fill(text);
    const model = page.getByRole("button", { name: "Model", exact: true });
    await expect(model).toHaveAttribute(
      "title",
      "Use workspace model defaults",
    );
    await model.click();
    const search = page.getByRole("combobox", { name: "Search models" });
    const manage = page.getByRole("button", {
      name: "Manage models",
      exact: true,
    });
    await expect(search).toBeFocused();
    await search.press("Tab");
    await expect(manage).toBeFocused();
    const modelSettings = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === "/api/model-settings" &&
        url.searchParams.get("cwd") === target &&
        response.request().method() === "GET";
    });
    await manage.press("Enter");
    expect((await modelSettings).ok()).toBe(true);
    const settings = page.getByRole("dialog", {
      name: "Settings",
      exact: true,
    });
    await expect(
      settings.getByText("This project uses Low.", { exact: true }),
    ).toBeVisible();
    await settings.getByRole("button", { name: "Clear default model" }).click();
    await expect(settings.getByText("Not set", { exact: true })).toBeVisible();
    await expect(settings.getByText("This project uses Secondary model.")).toBeVisible();
    await settings
      .getByRole("button", { name: "Add provider", exact: true })
      .click();
    await settings.getByLabel("Provider ID").fill("new-provider");
    await settings.getByLabel("Base URL").fill("http://localhost:9999/v1");
    await settings
      .getByLabel("API key", { exact: true })
      .fill("CONFIG_FIXTURE_SECRET");
    const providerSaved = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/model-settings/config" &&
        response.request().method() === "PATCH",
    );
    await settings.getByRole("button", { name: "Save", exact: true }).click();
    expect((await providerSaved).ok()).toBe(true);
    const addModel = settings.getByRole("button", {
      name: "Add model to new-provider",
      exact: true,
    });
    await expect(addModel).toBeFocused();
    await settings.getByRole("button", { name: "Remove provider new-provider" }).click();
    await expect(
      settings.getByRole("group", { name: "Remove configuration" }),
    ).toBeInViewport({ ratio: 1 });
    await settings.getByRole("button", { name: "Cancel", exact: true }).click();
    await addModel.click();
    await settings.getByLabel("Model ID", { exact: true }).fill("new-model");
    await settings
      .getByLabel("Display name", { exact: true })
      .fill("New available model");
    const form = settings.locator("form").filter({
      has: page.getByLabel("API type", { exact: true }),
    });
    const api = form.getByLabel("API type", { exact: true });
    const save = form.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await expect(api).toBeFocused();
    await api.fill("openai-completions");
    await form.getByLabel("Maximum output tokens").fill("512");
    await save.click();
    await expect(
      settings.getByRole("button", { name: "Edit declared model new-provider/new-model" }),
    ).toBeFocused();
    await settings
      .getByRole("combobox", { name: "Search available models" })
      .fill("new-provider/new-model");
    const common = settings.getByRole("checkbox", {
      name: "Common: New available model",
    });
    await expect(common).toBeVisible();
    await common.press("Space");
    await expect(common).toBeFocused();
    await settings
      .getByRole("radio", { name: "Default: New available model" })
      .click();
    await expect.poll(savedPreferences).toMatchObject({
      defaultProvider: "new-provider",
      defaultModel: "new-model",
      enabledModels: ["new-provider/new-model"],
    });
    await expect(
      settings.getByRole("radio", { name: "Default: New available model" }),
    ).toBeChecked();
    await settings.getByRole("button", { name: "Close settings" }).click();
    await expect(draft).toHaveValue(text);
    await expect(model).toHaveAttribute(
      "title",
      "Use workspace model defaults",
    );
    expect(modelChanges).toBe(0);
  } finally {
    await writeFile(preferences, original);
    if (originalConfig) await writeFile(configuration, originalConfig);
    else await rm(configuration, { force: true });
  }
});
