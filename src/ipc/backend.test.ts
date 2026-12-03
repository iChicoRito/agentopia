import { describe, expect, test, vi } from "vitest";

const invoke = vi.fn(async () => undefined);
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("integration toggle", () => {
  test("toggle sends set_integration_enabled", async () => {
    const { setIntegrationEnabled } = await import("./backend");
    await setIntegrationEnabled("codex", false);
    expect(invoke).toHaveBeenCalledWith("set_integration_enabled", { harness: "codex", enabled: false });
  });
});

describe("product catalog", () => {
  test("installProduct sends the catalog id", async () => {
    const { installProduct } = await import("./backend");
    await installProduct("pi");
    expect(invoke).toHaveBeenCalledWith("install_product", { product: "pi" });
  });

  test("openProductDownload sends the catalog id", async () => {
    const { openProductDownload } = await import("./backend");
    await openProductDownload("antigravity");
    expect(invoke).toHaveBeenCalledWith("open_product_download", { product: "antigravity" });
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
