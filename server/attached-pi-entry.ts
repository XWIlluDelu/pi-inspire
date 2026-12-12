import { resolve } from "node:path";
import type { AgentSessionRuntime } from "@earendil-works/pi-coding-agent";
import { attachControlForSession } from "../extensions/attach-control.js";
import { configuredModelScope, modelSettings } from "./model-catalog.js";
import { piInstallation } from "./pi-installation.js";
import { createPiSessionDirectoryResolver } from "./pi-session-directory.js";

const args = process.argv.slice(2);
if (
  (args.length !== 0 && (args.length !== 2 || args[0] !== "--session")) ||
  !process.stdin.isTTY ||
  !process.stdout.isTTY
) {
  console.error("Usage in a terminal: inspire pi [--session <session.jsonl>]");
  process.exitCode = 64;
} else {
  const {
    createAgentSessionFromServices,
    createAgentSessionRuntime,
    createAgentSessionServices,
    createCodemodeExtension,
    createMcpExtension,
    createToolSearchExtension,
    getAgentDir,
    InteractiveMode,
    SessionManager,
  } = piInstallation.sdk;
  const agentDir = getAgentDir();
  const cwd = process.cwd();
  const sessionDir = await createPiSessionDirectoryResolver()(cwd);
  const sessionManager = args[1]
    ? SessionManager.open(resolve(args[1]), sessionDir)
    : SessionManager.create(cwd, sessionDir);

  let runtime: AgentSessionRuntime;
  const attachControl = attachControlForSession(() => runtime.session);
  runtime = await createAgentSessionRuntime(
    async ({ cwd, agentDir, sessionManager, sessionStartEvent }) => {
      const services = await createAgentSessionServices({
        cwd,
        agentDir,
        settingsManager: modelSettings(cwd, agentDir),
        modelRuntimeSignal: AbortSignal.timeout(15_000),
        resourceLoaderOptions: {
          extensionFactories: [
            {
              name: "codemode",
              factory: createCodemodeExtension(),
              builtin: true,
              replaceable: true,
            },
            {
              name: "tool-search",
              factory: createToolSearchExtension(),
              builtin: true,
              replaceable: true,
            },
            {
              name: "mcp",
              factory: createMcpExtension(),
              builtin: true,
              replaceable: true,
            },
            {
              name: "inspire-attach-control",
              factory: attachControl,
              hidden: true,
            },
          ],
        },
      });
      const { scopedModels, selected } = await configuredModelScope(
        services,
        AbortSignal.timeout(15_000),
      );
      const initial = sessionManager.buildSessionContext().messages.length
        ? undefined
        : selected;
      const result = await createAgentSessionFromServices({
        services,
        sessionManager,
        sessionStartEvent,
        scopedModels,
        model: initial?.model,
        thinkingLevel: initial?.thinkingLevel,
      });
      return { ...result, services, diagnostics: services.diagnostics };
    },
    { cwd: sessionManager.getCwd(), agentDir, sessionManager },
  );
  await new InteractiveMode(runtime, {
    startupDiagnostics: [...runtime.diagnostics],
    modelFallbackMessage: runtime.modelFallbackMessage,
  }).run();
}
