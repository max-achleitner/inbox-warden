import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const PLUGIN_MANIFEST = "plugin/.claude-plugin/plugin.json";

/**
 * The plugin starts the npm package pinned to one exact version: Claude's plugin directory refuses
 * .mcpb bundles fetched from a URL and unpinned npx launchers.
 */
export function serverArgs(name, version) {
  return ["-y", `${name}@${version}`, "serve"];
}

function read(root, file) {
  return JSON.parse(readFileSync(join(root, file), "utf8"));
}

/** Everything that must carry package.json's version on every commit. */
export function versionProblems(root) {
  const pkg = read(root, "package.json");
  const plugin = read(root, PLUGIN_MANIFEST);
  const problems = [];
  if (plugin.version !== pkg.version) {
    problems.push(`${PLUGIN_MANIFEST} version is ${plugin.version}, expected ${pkg.version}`);
  }
  const server = plugin.mcpServers?.[pkg.name];
  const shown = [server?.command, ...(server?.args ?? [])].join(" ");
  const expected = ["npx", ...serverArgs(pkg.name, pkg.version)].join(" ");
  if (shown !== expected) {
    problems.push(`${PLUGIN_MANIFEST} starts "${shown}", expected "${expected}"`);
  }
  return problems;
}

export function syncVersions(root) {
  const pkg = read(root, "package.json");
  const plugin = read(root, PLUGIN_MANIFEST);
  plugin.version = pkg.version;
  plugin.mcpServers = {
    ...plugin.mcpServers,
    [pkg.name]: { ...plugin.mcpServers?.[pkg.name], command: "npx", args: serverArgs(pkg.name, pkg.version) },
  };
  writeFileSync(join(root, PLUGIN_MANIFEST), JSON.stringify(plugin, null, 2) + "\n");
}
