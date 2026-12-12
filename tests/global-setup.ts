import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";

/** Isolate each project's Host sockets and Pi attach-control registry. */
export default async function setup(project: TestProject) {
  const runtime = await mkdtemp(join(tmpdir(), "inspire-test-run-"));
  project.config.env.XDG_RUNTIME_DIR = runtime;
  return () => rm(runtime, { recursive: true, force: true });
}
