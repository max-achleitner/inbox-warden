import { describe, it, expect } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serverArgs, syncVersions, versionProblems } from "../lib/versions.mjs";

const env = { IMAP_MCP_EMAIL: "${user_config.email}" };

function fixture(pkgVersion, pluginVersion, serverVersion) {
  const root = mkdtempSync(join(tmpdir(), "versions-"));
  mkdirSync(join(root, "plugin", ".claude-plugin"), { recursive: true });
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "inbox-warden", version: pkgVersion }));
  writeFileSync(
    join(root, "plugin", ".claude-plugin", "plugin.json"),
    JSON.stringify({
      name: "inbox-warden",
      version: pluginVersion,
      mcpServers: { "inbox-warden": { command: "npx", args: serverArgs("inbox-warden", serverVersion), env } },
    }),
  );
  return root;
}

describe("versions", () => {
  it("pins the npm package to one exact version", () => {
    expect(serverArgs("inbox-warden", "1.0.0")).toEqual(["-y", "inbox-warden@1.0.0", "serve"]);
  });

  it("reports nothing when everything matches", () => {
    expect(versionProblems(fixture("1.0.0", "1.0.0", "1.0.0"))).toEqual([]);
  });

  it("reports a stale plugin version and server version", () => {
    expect(versionProblems(fixture("1.0.1", "1.0.0", "1.0.0"))).toEqual([
      "plugin/.claude-plugin/plugin.json version is 1.0.0, expected 1.0.1",
      'plugin/.claude-plugin/plugin.json starts "npx -y inbox-warden@1.0.0 serve", expected "npx -y inbox-warden@1.0.1 serve"',
    ]);
  });

  it("syncVersions fixes both fields and keeps everything else", () => {
    const root = fixture("1.1.0", "1.0.0", "1.0.0");
    syncVersions(root);
    expect(versionProblems(root)).toEqual([]);
    const plugin = JSON.parse(readFileSync(join(root, "plugin", ".claude-plugin", "plugin.json"), "utf8"));
    expect(plugin.name).toBe("inbox-warden");
    expect(plugin.mcpServers["inbox-warden"].env).toEqual(env);
  });
});

describe("plugin manifest", () => {
  const load = (file) => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"));
  const plugin = load("plugin/.claude-plugin/plugin.json");
  const bundle = load("mcpb/manifest.json");
  const pluginEnv = plugin.mcpServers["inbox-warden"].env;

  it("hands the server the same settings as the extension", () => {
    const { IMAP_MCP_ATTACHMENT_DIRS, ...shared } = pluginEnv;
    expect(shared).toEqual(bundle.server.mcp_config.env);
    // The extension passes several folders as arguments; plugin forms take a single directory.
    expect(IMAP_MCP_ATTACHMENT_DIRS).toBe("${user_config.attachment_dir}");
  });

  it("uses every setting, and gives each optional one a default so the server starts without it", () => {
    const used = Object.values(pluginEnv).map((value) => value.match(/^\$\{user_config\.(\w+)\}$/)[1]);
    expect(used.sort()).toEqual(Object.keys(plugin.userConfig).sort());
    for (const [key, field] of Object.entries(plugin.userConfig)) {
      if (!field.required) expect(field, key).toHaveProperty("default");
    }
    expect(plugin.userConfig.password.sensitive).toBe(true);
    expect(plugin.userConfig.allow_send.default).toBe(false);
    expect(plugin.userConfig.allow_delete.default).toBe(false);
  });
});
