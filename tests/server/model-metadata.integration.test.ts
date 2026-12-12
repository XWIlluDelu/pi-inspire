import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  ModelMetadataCatalog,
  queryModelMetadata,
} from "../../server/model-metadata.js";
import { ModelSettingsService } from "../../server/model-settings.js";
import { refreshWorkerCatalog } from "../../server/worker-status-request.js";
import { hostServices } from "../fixtures/host-services.js";
import { closeHostApiFixture, hostApiFixture } from "./fixtures/host-api.js";
import { modelWorkflowFixture } from "./fixtures/model-workflow.js";
import { nativeBridgeWorker } from "./fixtures/native-pi.js";

let root: string;
afterEach(async () => {
  vi.unstubAllEnvs();
  if (root) await rm(root, { recursive: true, force: true });
});

it("discovers native global/trusted-project registrations and resolves defaults over the same target without a session or model request", async () => {
  const f = await modelWorkflowFixture();
  root = f.root;
  const project = join(f.trusted, ".pi");
  const settingsFile = join(project, "settings.json");
  const settings = JSON.parse(await readFile(settingsFile, "utf8"));
  const enabledModels = [
    "project-router/auto",
    "global-native/a",
    "global-native/*:high",
    "missing/model",
  ];
  await writeFile(
    settingsFile,
    JSON.stringify({
      ...settings,
      enabledModels,
      modelThinkingLevels: {
        "project-native/a": "medium",
        "project-native/b": "invalid-value",
      },
    }),
  );
  await mkdir(join(f.agent, "prompts"));
  await writeFile(join(f.agent, "prompts", "review.md"), "Review $@");
  await mkdir(join(project, "skills", "check"), { recursive: true });
  await writeFile(
    join(project, "skills", "check", "SKILL.md"),
    "---\nname: check\ndescription: Check changes\n---\nReview the changes.",
  );
  const broken = join(f.agent, "broken.ts");
  await writeFile(
    broken,
    'export default () => { throw new Error("PRIVATE EXTENSION DETAIL"); };',
  );
  const globalPath = join(f.agent, "settings.json");
  const global = JSON.parse(await readFile(globalPath, "utf8"));
  global.extensions.push(broken);
  await writeFile(globalPath, JSON.stringify(global));
  const catalog = new ModelMetadataCatalog();
  const readMetadata = vi.spyOn(catalog, "read");
  const host = await hostApiFixture({
    services: { cwd: f.root, ...hostServices(f.root) },
    modelMetadata: catalog,
    modelSettings: new ModelSettingsService(f.agent),
  });
  try {
    const endpoint = host.localRequest;
    const modelsAt = (cwd: string) =>
      endpoint.get("/api/models").query({ cwd }).expect(200);
    const settingsAt = (cwd: string) =>
      endpoint.get("/api/model-settings").query({ cwd }).expect(200);

    const bootstrap = await endpoint.get("/api/bootstrap").expect(200);
    expect(bootstrap.body.startupSessionId).toBeNull();
    expect(bootstrap.body).not.toHaveProperty("snapshot");
    expect(readMetadata).not.toHaveBeenCalled();

    const [{ body: trusted }, { body: untrusted }] = await Promise.all([
      modelsAt(f.trusted),
      modelsAt(f.untrusted),
    ]);
    const identities = (models: { provider: string; id: string }[]) =>
      models.map(({ provider, id }) => `${provider}/${id}`);
    const globalIds = [
      "global-native/a",
      "global-legacy/legacy",
      "global-router/auto",
    ];
    expect(identities(trusted.models)).toEqual(
      expect.arrayContaining([
        ...globalIds,
        "project-native/a",
        "project-legacy/legacy",
        "project-router/auto",
      ]),
    );
    expect(identities(untrusted.models)).toEqual(
      expect.arrayContaining(globalIds),
    );
    expect(
      identities(untrusted.models).filter((id) => id.startsWith("project-")),
    ).toEqual([]);
    expect(trusted.warning).toContain("Some Pi extensions could not load");
    expect(JSON.stringify(trusted)).not.toContain("PRIVATE EXTENSION DETAIL");
    expect(trusted.defaults).toMatchObject({
      cwd: f.trusted,
      model: { provider: "project-router", id: "auto", virtual: true },
      thinkingLevel: "low",
    });
    expect(untrusted.defaults).toMatchObject({
      model: { provider: "global-router", id: "auto", virtual: true },
      thinkingLevel: "high",
    });
    expect(trusted.thinkingPreferences).toEqual({
      defaultLevel: "low",
      byModel: { "project-native/a": "medium" },
    });
    expect(untrusted.thinkingPreferences).toEqual({
      defaultLevel: "high",
      byModel: {},
    });
    expect(untrusted.warning).toContain("not trusted");
    expect(
      trusted.models.find(
        ({ provider }: { provider: string }) => provider === "project-router",
      ),
    ).toMatchObject({
      thinkingLevelMap: { off: null, low: "low", high: "high", max: null },
    });
    expect(trusted.commands.map(({ name }: { name: string }) => name)).toEqual(
      expect.arrayContaining([
        "global-mode",
        "project-mode",
        "shared-mode:1",
        "shared-mode:2",
      ]),
    );
    expect(untrusted.commands).not.toContainEqual(
      expect.objectContaining({ name: "project-mode" }),
    );
    expect(trusted.commands).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "review", source: "prompt" }),
        expect.objectContaining({ name: "skill:check", source: "skill" }),
      ]),
    );
    expect((await settingsAt(f.untrusted)).body).toMatchObject({
      effective: { defaultModel: { provider: "global-router" } },
      projectOverrides: [],
    });

    const current = await settingsAt(f.trusted);
    expect(current.body.models).toEqual(trusted.models);
    expect(current.body.nativeApiProviders).toContain("openai");
    expect(current.body.nativeApiProviders).not.toContain("global-native");
    const declaration = await endpoint
      .patch("/api/model-settings/config")
      .query({ cwd: f.trusted })
      .send({
        revision: current.body.configRevision,
        edit: {
          kind: "model",
          provider: "global-native",
          values: { id: "a", name: "Still editable" },
        },
      })
      .expect(200);
    expect(declaration.body.snapshot).toMatchObject({
      effective: { enabledModels },
      models: expect.arrayContaining([
        expect.objectContaining({
          provider: "global-native",
          id: "a",
          name: "Still editable",
        }),
      ]),
      providers: [{ id: "global-native" }],
    });
    expect(await readdir(f.sessions)).toEqual([]);
    expect(await readFile(f.events, "utf8")).not.toMatch(
      /session_start|agent_start|request|route/,
    );
  } finally {
    await closeHostApiFixture(host);
  }
}, 120_000);

it("keeps extension models and reports malformed models.json without exposing its contents", async () => {
  const f = await modelWorkflowFixture();
  root = f.root;
  await writeFile(
    join(f.agent, "models.json"),
    '{"providers":{"x":{"apiKey":PRIVATE_KEY}}}',
  );
  const catalog = await queryModelMetadata(f.trusted);
  expect(
    catalog.models.some((model) => model.provider === "project-native"),
  ).toBe(true);
  const { rpc, bridge } = nativeBridgeWorker(
    f,
    "tests/fixtures/pi-model-workflow-extension.ts",
  );
  const warnings: string[] = [];
  rpc.on("event", (event) => {
    if (event.method === "notify") warnings.push(event.message);
  });
  try {
    await rpc.start();
    const { sessionId } = await rpc.request<{ sessionId: string }>({
      type: "get_state",
    });
    const refreshed = await refreshWorkerCatalog(rpc, bridge, sessionId);
    expect(refreshed).toContain("models.json");
    expect(refreshed).not.toContain("PRIVATE");
    expect(warnings).toContain(refreshed);
    expect(catalog.warning).toBe(refreshed);
  } finally {
    await rpc.stop();
  }
}, 20_000);

it("validates model edits over extension providers in the selected trusted workspace and explicit agent directory", async () => {
  const f = await modelWorkflowFixture();
  root = f.root;
  const service = new ModelSettingsService(f.agent);
  const path = join(f.agent, "models.json");
  await writeFile(
    path,
    JSON.stringify({
      providers: {
        "global-native": { models: [{ id: "a", name: "Native override" }] },
        "global-legacy": {
          modelOverrides: { legacy: { name: "Legacy override" } },
        },
        "project-native": { models: [{ id: "a", name: "Project override" }] },
      },
    }),
  );
  // An explicit configuration authority must not inherit a different Host agent dir.
  vi.stubEnv("PI_CODING_AGENT_DIR", join(f.root, "other-agent"));
  const revision = async () =>
    (await service.read(f.trusted, [])).configRevision;
  await service.saveConfig(f.trusted, await revision(), {
    kind: "provider",
    id: "anthropic",
    values: { baseUrl: "https://proxy.example.invalid" },
  });
  await service.saveConfig(f.trusted, await revision(), {
    kind: "model",
    provider: "global-native",
    originalId: "a",
    values: { id: "a", name: "Edited native model" },
  });
  const saved = await readFile(path, "utf8");
  expect(JSON.parse(saved).providers["global-native"].models).toEqual([
    { id: "a", name: "Edited native model" },
  ]);
  await expect(
    service.saveConfig(f.untrusted, await revision(), {
      kind: "provider",
      id: "anthropic",
      values: { baseUrl: "https://other.example.invalid" },
    }),
  ).rejects.toMatchObject({ status: 400 });
  expect(await readFile(path, "utf8")).toBe(saved);
  vi.stubEnv("PI_CODING_AGENT_DIR", f.agent);
  const metadata = await queryModelMetadata(f.trusted);
  expect(metadata.models).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        provider: "global-native",
        id: "a",
        name: "Edited native model",
      }),
      expect.objectContaining({ provider: "global-legacy", id: "legacy" }),
      expect.objectContaining({
        provider: "project-native",
        id: "a",
        name: "Project override",
      }),
    ]),
  );
  expect(await readdir(f.sessions)).toEqual([]);
  expect(await readFile(f.events, "utf8")).not.toMatch(
    /session_start|agent_start|request|route/,
  );
}, 120_000);

it("retires an extension factory's descendants even if it fails", async () => {
  const f = await modelWorkflowFixture();
  root = f.root;
  const extension = join(f.agent, "descendant.ts");
  const pidFile = join(f.root, "descendant.pid");
  await writeFile(
    extension,
    `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
    export default () => { const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], {stdio:"ignore"});
    writeFileSync(${JSON.stringify(pidFile)}, String(child.pid)); throw new Error("fixture failure"); };`,
  );
  await writeFile(
    join(f.agent, "settings.json"),
    JSON.stringify({ extensions: [extension], defaultProjectTrust: "never" }),
  );
  let pid: number | undefined;
  try {
    const metadata = await queryModelMetadata(f.untrusted);
    expect(metadata.warning).toContain("Some Pi extensions could not load");
    pid = Number(await readFile(pidFile, "utf8"));
    await vi.waitFor(async () => {
      try {
        process.kill(pid!, 0);
        if (process.platform === "linux")
          expect(await readFile(`/proc/${pid}/stat`, "utf8")).toMatch(/\) Z /);
        else throw new Error("Factory descendant is still running");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
      }
    });
  } finally {
    if (pid) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        /* Already retired by query cleanup. */
      }
    }
  }
}, 10_000);
