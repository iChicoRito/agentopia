import { beforeEach, describe, expect, test, vi } from "vitest";
import type { UpdateCheck, UpdateProgress } from "../ipc/backend";

const backend = vi.hoisted(() => ({
  checkForUpdate: vi.fn<() => Promise<UpdateCheck>>(),
  downloadUpdate: vi.fn<() => Promise<void>>(),
  applyUpdate: vi.fn<() => Promise<void>>(),
  onUpdateProgress: vi.fn<(handler: (progress: UpdateProgress) => void) => Promise<() => void>>(),
}));
vi.mock("../ipc/backend", () => backend);

import { initialUpdates, useUpdates } from "./updates";

const upToDate: UpdateCheck = { currentVersion: "0.1.2", latestVersion: "0.1.2", available: false, installerSize: null };

let emit: ((progress: UpdateProgress) => void) | undefined;
const off = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  emit = undefined;
  useUpdates.setState(initialUpdates);
  backend.checkForUpdate.mockResolvedValue(upToDate);
  backend.downloadUpdate.mockResolvedValue();
  backend.applyUpdate.mockResolvedValue();
  backend.onUpdateProgress.mockImplementation(async (handler) => {
    emit = handler;
    return off;
  });
});

describe("the update store", () => {
  test("a found version opens the notice with its size", async () => {
    backend.checkForUpdate.mockResolvedValue({ currentVersion: "0.1.2", latestVersion: "0.2.0", available: true, installerSize: 12_345_678 });
    await useUpdates.getState().check();
    expect(useUpdates.getState()).toMatchObject({
      phase: "available",
      currentVersion: "0.1.2",
      latestVersion: "0.2.0",
      installerSize: 12_345_678,
      toastOpen: true,
      error: null,
      retry: null,
    });
  });

  test("the newest version already installed settles without a notice", async () => {
    await useUpdates.getState().check();
    expect(useUpdates.getState()).toMatchObject({ phase: "current", currentVersion: "0.1.2", latestVersion: "0.1.2", toastOpen: false });
  });

  test("a silent check that fails leaves the screen as it was", async () => {
    backend.checkForUpdate.mockRejectedValue("offline");
    await useUpdates.getState().check({ silent: true });
    expect(useUpdates.getState()).toMatchObject({ phase: "idle", error: null, retry: null, toastOpen: false });
  });

  test("a manual check that fails reports the message without the notice", async () => {
    backend.checkForUpdate.mockRejectedValue("offline");
    await useUpdates.getState().check();
    expect(useUpdates.getState()).toMatchObject({ phase: "error", error: "offline", retry: "check", toastOpen: false });
  });

  test("a check while downloading does nothing", async () => {
    useUpdates.setState({ phase: "downloading" });
    await useUpdates.getState().check();
    expect(backend.checkForUpdate).not.toHaveBeenCalled();
    expect(useUpdates.getState().phase).toBe("downloading");
  });

  test("a download reports its progress and then becomes ready", async () => {
    let finish!: () => void;
    backend.downloadUpdate.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    useUpdates.setState({ phase: "available", latestVersion: "0.2.0", installerSize: 10_000_000 });
    const running = useUpdates.getState().download();
    await vi.waitFor(() => expect(emit).toBeDefined());
    emit!({ downloaded: 2_500_000, total: 10_000_000 });
    expect(useUpdates.getState()).toMatchObject({ phase: "downloading", downloaded: 2_500_000, total: 10_000_000, toastOpen: true });
    finish();
    await running;
    expect(useUpdates.getState()).toMatchObject({ phase: "ready", downloaded: 2_500_000, toastOpen: true, error: null });
    expect(off).toHaveBeenCalledTimes(1);
  });

  test("a download that fails keeps the notice open with the message", async () => {
    backend.downloadUpdate.mockRejectedValueOnce("disk full");
    await useUpdates.getState().download();
    expect(useUpdates.getState()).toMatchObject({ phase: "error", error: "disk full", retry: "download", toastOpen: true });
    expect(off).toHaveBeenCalledTimes(1);
  });

  test("a download that finishes reopens a dismissed notice", async () => {
    useUpdates.setState({ phase: "available", latestVersion: "0.2.0", toastOpen: true });
    const running = useUpdates.getState().download();
    await vi.waitFor(() => expect(emit).toBeDefined());
    useUpdates.getState().dismiss();
    expect(useUpdates.getState().toastOpen).toBe(false);
    await running;
    expect(useUpdates.getState()).toMatchObject({ phase: "ready", toastOpen: true });
  });

  test("dismiss closes the notice and keeps the phase", () => {
    useUpdates.setState({ phase: "available", latestVersion: "0.2.0", toastOpen: true });
    useUpdates.getState().dismiss();
    expect(useUpdates.getState()).toMatchObject({ phase: "available", toastOpen: false });
  });

  test("apply runs only from ready", async () => {
    useUpdates.setState({ phase: "available" });
    await useUpdates.getState().apply();
    expect(backend.applyUpdate).not.toHaveBeenCalled();

    useUpdates.setState({ phase: "ready" });
    await useUpdates.getState().apply();
    expect(backend.applyUpdate).toHaveBeenCalledTimes(1);
    expect(useUpdates.getState().phase).toBe("applying");
  });

  test("apply that fails reports the message and reopens the notice", async () => {
    backend.applyUpdate.mockRejectedValueOnce("installer failed");
    useUpdates.setState({ phase: "ready", latestVersion: "0.2.0" });
    await useUpdates.getState().apply();
    expect(useUpdates.getState()).toMatchObject({ phase: "error", error: "installer failed", retry: "apply", toastOpen: true });
  });

  test("a failed install can be tried again", async () => {
    useUpdates.setState({ phase: "error", error: "installer failed", retry: "apply", latestVersion: "0.2.0", toastOpen: true });
    await useUpdates.getState().apply();
    expect(backend.applyUpdate).toHaveBeenCalledTimes(1);
    expect(useUpdates.getState().phase).toBe("applying");
  });
});
