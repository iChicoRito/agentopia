import { describe, expect, test } from "vitest";
import type { ProductStatus } from "../../ipc/backend";
import * as productRows from "./productRows";
import { canDownload, downloadFor, productSource } from "./productRows";

const base: ProductStatus = {
  id: "pi",
  name: "Pi",
  kind: "cli",
  status: "not_detected",
  evidence: [],
  lookedIn: ["PATH"],
  programs: ["pi"],
  commands: [
    { os: "windows", shell: "powershell", command: "irm https://pi.dev/install.ps1 | iex", needs: null, sourceUrl: "https://pi.dev" },
  ],
  downloads: [],
  guideUrl: null,
  note: null,
  found: [],
  program: null,
  running: 0,
  harness: "generic",
};

const desktop: ProductStatus = {
  ...base,
  id: "antigravity",
  name: "Antigravity",
  kind: "desktop",
  commands: [],
  downloads: [
    { os: "windows", url: "https://antigravity.google/download/", requirements: null },
    { os: "macos", url: "https://antigravity.google/download/", requirements: "Apple Silicon" },
  ],
};

describe("catalog product rows", () => {
  test("links the agent source instead of inventing a product agent count", () => {
    expect(productSource(base)).toBe("Agents appear in Other tools");
    expect(productSource({ ...base, harness: "codex" })).toBe("Agents appear in Codex");
    expect(productSource({ ...base, harness: null })).toBe("Presence only, no agent stream");
  });

  test("the download is picked by platform and never invented", () => {
    expect(downloadFor(desktop, "windows")?.url).toBe("https://antigravity.google/download/");
    expect(downloadFor(desktop, "macos")?.requirements).toBe("Apple Silicon");
    expect(downloadFor(base, "windows")).toBeNull();
    expect(downloadFor({ ...desktop, downloads: [] }, "windows")).toBeNull();
  });

  test("Download belongs to an unproven desktop install with a Windows entry", () => {
    expect(canDownload(desktop)).toBe(true);
    expect(canDownload({ ...desktop, status: "files_found_only" })).toBe(true);
    expect(canDownload({ ...desktop, status: "detected" })).toBe(false);
    expect(canDownload(base)).toBe(false);
    const macOnly = { ...desktop, downloads: desktop.downloads.filter((entry) => entry.os === "macos") };
    expect(canDownload(macOnly)).toBe(false);
  });

  test("an Install action stays gone", () => {
    expect("productAction" in productRows).toBe(false);
    expect("productCanInstall" in productRows).toBe(false);
  });
});
