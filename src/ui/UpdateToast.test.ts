import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { UpdatePhase } from "../store/updates";

/** The store fields the notice reads. */
type UpdateState = {
  phase: UpdatePhase;
  currentVersion: string | null;
  latestVersion: string | null;
  installerSize: number | null;
  downloaded: number;
  total: number | null;
  error: string | null;
  retry: "check" | "download" | "apply" | null;
  toastOpen: boolean;
};

/**
 * Zustand's React hook reads the store's creation-time state on the server, so this markup test
 * renders against a plain state object. The flow itself is covered by src/store/updates.test.ts.
 */
const updates = vi.hoisted(() => {
  const initial: UpdateState = {
    phase: "idle",
    currentVersion: null,
    latestVersion: null,
    installerSize: null,
    downloaded: 0,
    total: null,
    error: null,
    retry: null,
    toastOpen: false,
  };
  return { initial, state: { ...initial } };
});
vi.mock("../store/updates", () => ({
  initialUpdates: updates.initial,
  useUpdates: (selector: (state: UpdateState) => unknown) => selector(updates.state),
}));

import { UpdateToast } from "./UpdateToast";

const toast = () => renderToStaticMarkup(createElement(UpdateToast));
const show = (state: Partial<UpdateState>) => {
  updates.state = { ...updates.initial, ...state };
};

beforeEach(() => {
  updates.state = { ...updates.initial };
});

describe("the update notice", () => {
  test("draws nothing while it is closed", () => {
    expect(toast()).toBe("");
  });

  test("an available version names both versions and offers the download", () => {
    show({ phase: "available", currentVersion: "0.1.2", latestVersion: "0.2.0", toastOpen: true });
    const markup = toast();
    expect(markup).toContain("Update available");
    expect(markup).toContain("Agentopia 0.2.0 is ready to download. You&#x27;re on 0.1.2.");
    expect(markup).toContain(">Update now<");
    expect(markup).toContain(">Later<");
    expect(markup).toContain('aria-label="Dismiss update notice"');
  });

  test("the available sentence drops the running version when it is unknown", () => {
    show({ phase: "available", latestVersion: "0.2.0", toastOpen: true });
    expect(toast()).toContain("Agentopia 0.2.0 is ready to download.");
  });

  test("a download shows its size and a progress bar, with no buttons", () => {
    show({ phase: "downloading", installerSize: 10_000_000, downloaded: 5_000_000, toastOpen: true });
    const markup = toast();
    expect(markup).toContain("Downloading update");
    expect(markup).toContain("5.0 MB of 10.0 MB");
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-label="Downloading the update"');
    expect(markup).toContain('aria-valuenow="50"');
    expect(markup).toContain("width:50%");
    expect(markup).not.toContain(">Update now<");
    expect(markup).not.toContain(">Later<");
  });

  test("a ready download asks to restart and offers to wait", () => {
    show({ phase: "ready", latestVersion: "0.2.0", toastOpen: true });
    const markup = toast();
    expect(markup).toContain("Update ready");
    expect(markup).toContain("Restart Agentopia to install 0.2.0.");
    expect(markup).toContain(">Restart and install<");
    expect(markup).toContain(">Later<");
  });

  test("installing disables its buttons while the app restarts", () => {
    show({ phase: "applying", latestVersion: "0.2.0", toastOpen: true });
    const markup = toast();
    expect(markup).toContain("Installing update");
    expect(markup).toContain("Agentopia will restart in a moment.");
    expect(markup).toContain(">Restart and install<");
    expect(markup).toContain(">Later<");
    expect(markup.match(/<button[^>]*disabled=""/g)).toHaveLength(2);
  });

  test("a failure says what happened and offers another try", () => {
    show({ phase: "error", error: "network down", latestVersion: "0.2.0", retry: "download", toastOpen: true });
    const markup = toast();
    expect(markup).toContain("Update didn&#x27;t finish");
    expect(markup).toContain("network down");
    expect(markup).toContain(">Try again<");
    expect(markup).toContain(">Close<");
  });
});
