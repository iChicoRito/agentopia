import { beforeAll, describe, expect, test, vi } from "vitest";
import type { DownloadEntry, Evidence, HookInfo, InstallCommand, Integration, MonitorStatus, ProductStatus } from "./backend";
import monitorStatusSample from "./monitor-status.sample.json";

const invoke = vi.fn(async () => undefined);
const listen = vi.fn(async (_event: string, _handler: (event: { payload: unknown }) => void) => () => {});
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen }));

// The first import transforms this module and its imports; on a busy machine that can take
// longer than a per-test timeout, so warm it outside the tests.
beforeAll(async () => {
  await import("./backend");
}, 30_000);

/** Fails with the missing field's name: a TypeScript field absent from the committed Rust sample. */
function expectPresent(value: object, fields: readonly string[], label: string): void {
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) {
      throw new Error(`${label} is missing the required field "${field}"`);
    }
  }
}

// The field lists are checked both ways: `satisfies` rejects a misspelled name, and the exhaustive
// constants fail `npm run build` when a type gains a field that is not listed. `npm test` does not
// type-check, so the sample test below covers the runtime half and the build gate covers the rest.
const MONITOR_STATUS_FIELDS = [
  "configDirs",
  "watchedRoots",
  "liveProcesses",
  "integrations",
  "products",
  "errors",
  "startedAtMs",
] as const satisfies readonly (keyof MonitorStatus)[];

const INTEGRATION_FIELDS = [
  "harness",
  "kind",
  "status",
  "evidence",
  "lookedIn",
  "programs",
  "commands",
  "guideUrl",
  "note",
  "found",
  "program",
  "monitoring",
  "running",
  "lastEventMs",
  "hooks",
  "enabled",
] as const satisfies readonly (keyof Integration)[];

const PRODUCT_FIELDS = [
  "id",
  "name",
  "kind",
  "status",
  "evidence",
  "lookedIn",
  "programs",
  "commands",
  "downloads",
  "guideUrl",
  "note",
  "found",
  "program",
  "running",
  "harness",
] as const satisfies readonly (keyof ProductStatus)[];

const HOOK_FIELDS = ["file", "state", "missing", "relayPresent", "lastHookMs"] as const satisfies readonly (keyof HookInfo)[];

const COMMAND_FIELDS = ["os", "shell", "command", "needs", "sourceUrl"] as const satisfies readonly (keyof InstallCommand)[];

const DOWNLOAD_FIELDS = ["os", "url", "requirements"] as const satisfies readonly (keyof DownloadEntry)[];

const EVIDENCE_FIELDS = ["path", "kind"] as const satisfies readonly (keyof Evidence)[];

type UnlistedMonitorStatusField = Exclude<keyof MonitorStatus, (typeof MONITOR_STATUS_FIELDS)[number]>;
const MONITOR_STATUS_IS_EXHAUSTIVE: UnlistedMonitorStatusField extends never ? true : UnlistedMonitorStatusField = true;

type UnlistedIntegrationField = Exclude<keyof Integration, (typeof INTEGRATION_FIELDS)[number]>;
const INTEGRATION_IS_EXHAUSTIVE: UnlistedIntegrationField extends never ? true : UnlistedIntegrationField = true;

type UnlistedProductField = Exclude<keyof ProductStatus, (typeof PRODUCT_FIELDS)[number]>;
const PRODUCT_IS_EXHAUSTIVE: UnlistedProductField extends never ? true : UnlistedProductField = true;

type UnlistedHookField = Exclude<keyof HookInfo, (typeof HOOK_FIELDS)[number]>;
const HOOK_IS_EXHAUSTIVE: UnlistedHookField extends never ? true : UnlistedHookField = true;

type UnlistedCommandField = Exclude<keyof InstallCommand, (typeof COMMAND_FIELDS)[number]>;
const COMMAND_IS_EXHAUSTIVE: UnlistedCommandField extends never ? true : UnlistedCommandField = true;

type UnlistedDownloadField = Exclude<keyof DownloadEntry, (typeof DOWNLOAD_FIELDS)[number]>;
const DOWNLOAD_IS_EXHAUSTIVE: UnlistedDownloadField extends never ? true : UnlistedDownloadField = true;

type UnlistedEvidenceField = Exclude<keyof Evidence, (typeof EVIDENCE_FIELDS)[number]>;
const EVIDENCE_IS_EXHAUSTIVE: UnlistedEvidenceField extends never ? true : UnlistedEvidenceField = true;

describe("integration toggle", () => {
  test("toggle sends set_integration_enabled", async () => {
    const { setIntegrationEnabled } = await import("./backend");
    await setIntegrationEnabled("codex", false);
    expect(invoke).toHaveBeenCalledWith("set_integration_enabled", { harness: "codex", enabled: false });
  });
});

describe("product catalog", () => {
  test("the installer wrappers are gone", async () => {
    const backend = await import("./backend");
    expect("installProduct" in backend).toBe(false);
    expect("installHarness" in backend).toBe(false);
  });

  test("openProductDownload sends the catalog id and the default platform", async () => {
    const { openProductDownload } = await import("./backend");
    await openProductDownload("antigravity");
    expect(invoke).toHaveBeenCalledWith("open_product_download", { product: "antigravity", platform: null });
  });

  test("openProductDownload can ask for the macOS reference page", async () => {
    const { openProductDownload } = await import("./backend");
    await openProductDownload("deepseek_desktop", "macos");
    expect(invoke).toHaveBeenCalledWith("open_product_download", { product: "deepseek_desktop", platform: "macos" });
  });

  test("a refused download rejection reaches the caller", async () => {
    const { openProductDownload } = await import("./backend");
    invoke.mockImplementationOnce(async () => {
      throw "unknown product";
    });
    await expect(openProductDownload("not_a_product")).rejects.toBe("unknown product");
    expect(invoke).toHaveBeenLastCalledWith("open_product_download", { product: "not_a_product", platform: null });
  });

  test("no exported runtime helper mentions install", async () => {
    const backend = await import("./backend");
    const names = Object.keys(backend).filter((name) => /install/i.test(name));
    expect(names).toEqual([]);
  });
});

describe("cross-language wire contract", () => {
  const sample = monitorStatusSample as unknown as MonitorStatus;

  test("the committed MonitorStatus sample carries every field the TS types require", () => {
    expectPresent(sample, MONITOR_STATUS_FIELDS, "MonitorStatus");
    expect(sample.integrations.length).toBeGreaterThan(0);
    expect(sample.products.length).toBeGreaterThan(0);

    for (const [index, row] of sample.integrations.entries()) {
      expectPresent(row, INTEGRATION_FIELDS, `integrations[${index}]`);
      row.evidence.forEach((item, itemIndex) => expectPresent(item, EVIDENCE_FIELDS, `integrations[${index}].evidence[${itemIndex}]`));
      row.commands.forEach((command, commandIndex) =>
        expectPresent(command, COMMAND_FIELDS, `integrations[${index}].commands[${commandIndex}]`),
      );
      if (row.hooks !== null) expectPresent(row.hooks, HOOK_FIELDS, `integrations[${index}].hooks`);
    }
    for (const [index, row] of sample.products.entries()) {
      expectPresent(row, PRODUCT_FIELDS, `products[${index}]`);
      row.evidence.forEach((item, itemIndex) => expectPresent(item, EVIDENCE_FIELDS, `products[${index}].evidence[${itemIndex}]`));
      row.commands.forEach((command, commandIndex) => expectPresent(command, COMMAND_FIELDS, `products[${index}].commands[${commandIndex}]`));
      row.downloads.forEach((download, downloadIndex) =>
        expectPresent(download, DOWNLOAD_FIELDS, `products[${index}].downloads[${downloadIndex}]`),
      );
    }

    // A field check is only meaningful if the sample actually exercises the nested shapes.
    const commands = [...sample.integrations.flatMap((row) => row.commands), ...sample.products.flatMap((row) => row.commands)];
    const evidence = [...sample.integrations.flatMap((row) => row.evidence), ...sample.products.flatMap((row) => row.evidence)];
    expect(commands.length).toBeGreaterThan(0);
    expect(evidence.length).toBeGreaterThan(0);
    expect(sample.products.flatMap((row) => row.downloads).length).toBeGreaterThan(0);
    expect(sample.integrations.some((row) => row.hooks !== null)).toBe(true);
    expect(sample.integrations.some((row) => row.guideUrl !== null && row.note !== null)).toBe(true);

    expect(MONITOR_STATUS_IS_EXHAUSTIVE).toBe(true);
    expect(INTEGRATION_IS_EXHAUSTIVE).toBe(true);
    expect(PRODUCT_IS_EXHAUSTIVE).toBe(true);
    expect(HOOK_IS_EXHAUSTIVE).toBe(true);
    expect(COMMAND_IS_EXHAUSTIVE).toBe(true);
    expect(DOWNLOAD_IS_EXHAUSTIVE).toBe(true);
    expect(EVIDENCE_IS_EXHAUSTIVE).toBe(true);
  });
});

describe("settings", () => {
  test("saving settings sends save_settings with the whole object", async () => {
    const { saveSettings } = await import("./backend");
    const settings = { autostart: true, retentionDays: 30, notifyPermission: true, notifyError: false, notifyCompleted: true, layout: "default" };
    await saveSettings(settings);
    expect(invoke).toHaveBeenCalledWith("save_settings", { settings });
  });
});

describe("compact window", () => {
  test("compact button sends set_compact", async () => {
    const { setCompact } = await import("./backend");
    await setCompact(true);
    expect(invoke).toHaveBeenCalledWith("set_compact", { compact: true });
  });
});

describe("updates", () => {
  test("checkForUpdate sends check_for_update", async () => {
    const { checkForUpdate } = await import("./backend");
    await checkForUpdate();
    expect(invoke).toHaveBeenCalledWith("check_for_update");
  });

  test("downloadUpdate sends download_update", async () => {
    const { downloadUpdate } = await import("./backend");
    await downloadUpdate();
    expect(invoke).toHaveBeenCalledWith("download_update");
  });

  test("applyUpdate sends apply_update", async () => {
    const { applyUpdate } = await import("./backend");
    await applyUpdate();
    expect(invoke).toHaveBeenCalledWith("apply_update");
  });

  test("onUpdateProgress listens to update://progress and forwards the payload", async () => {
    const { onUpdateProgress } = await import("./backend");
    const received: unknown[] = [];
    const off = await onUpdateProgress((progress) => received.push(progress));
    expect(listen).toHaveBeenLastCalledWith("update://progress", expect.any(Function));
    const handler = listen.mock.calls[listen.mock.calls.length - 1][1];
    handler({ payload: { downloaded: 5_000_000, total: 10_000_000 } });
    expect(received).toEqual([{ downloaded: 5_000_000, total: 10_000_000 }]);
    expect(off).toBeTypeOf("function");
  });
});

describe("saved offices", () => {
  test("listOffices sends list_offices with nothing", async () => {
    const { listOffices } = await import("./backend");
    await listOffices();
    expect(invoke).toHaveBeenCalledWith("list_offices");
  });

  test("readOffice sends read_office with the name", async () => {
    const { readOffice } = await import("./backend");
    await readOffice("lab");
    expect(invoke).toHaveBeenCalledWith("read_office", { name: "lab" });
  });

  test("saveOffice sends save_office with the name and text", async () => {
    const { saveOffice } = await import("./backend");
    await saveOffice("lab", "{}");
    expect(invoke).toHaveBeenCalledWith("save_office", { name: "lab", text: "{}" });
  });
});
