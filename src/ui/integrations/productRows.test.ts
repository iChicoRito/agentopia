import { describe, expect, test } from "vitest";
import type { ProductStatus } from "../../ipc/backend";
import { productAction, productCanInstall, productSource } from "./productRows";

const base: ProductStatus = {
  id: "pi",
  name: "Pi",
  kind: "cli",
  installed: false,
  found: [],
  program: null,
  running: 0,
  install: { kind: "command", command: "irm https://pi.dev/install.ps1 | iex", needs: null },
  harness: "generic",
};

describe("catalog product rows", () => {
  test("links the agent source instead of inventing a product agent count", () => {
    expect(productSource(base)).toBe("Agents appear in Other tools");
    expect(productSource({ ...base, harness: "codex" })).toBe("Agents appear in Codex");
    expect(productSource({ ...base, harness: null })).toBe("Presence only, no agent stream");
  });

  test("one action per product", () => {
    expect(productAction(base)).toBe("install");
    expect(productAction({ ...base, install: { kind: "download", url: "https://antigravity.google/download" } })).toBe("download");
    expect(productAction({ ...base, install: null })).toBeNull();
  });

  test("a command stays installable only while missing and ready", () => {
    expect(productCanInstall(base)).toBe(true);
    expect(productCanInstall({ ...base, installed: true })).toBe(false);
    expect(productCanInstall({ ...base, install: { kind: "command", command: "npm.cmd install -g pi", needs: "Node.js (npm)" } })).toBe(false);
    expect(productCanInstall({ ...base, install: { kind: "download", url: "https://example.com" } })).toBe(false);
  });
});
