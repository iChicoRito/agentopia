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
