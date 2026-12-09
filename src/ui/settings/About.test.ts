import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { UpdatePhase } from "../../store/updates";

/** The store fields the About card reads. */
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
vi.mock("../../store/updates", () => ({
  initialUpdates: updates.initial,
  useUpdates: (selector: (state: UpdateState) => unknown) => selector(updates.state),
}));

import { APP_VERSION } from "../version";
import { About } from "./About";

const about = () => renderToStaticMarkup(createElement(About));
const show = (state: Partial<UpdateState>) => {
  updates.state = { ...updates.initial, ...state };
};

beforeEach(() => {
  updates.state = { ...updates.initial };
});

describe("the About card", () => {
  test("names the developer, the version and the updates row", () => {
    const markup = about();
    expect(markup).toContain("Developer");
    expect(markup).toContain("Mark Adrianne Salunga");
    expect(markup).toContain("Version");
    expect(markup).toContain(APP_VERSION);
    expect(markup).toContain("Updates");
  });

  test("names the app, its promise and the icon pack", () => {
    const markup = about();
    expect(markup).toContain("Agentopia");
    expect(markup).toContain("Reads agent files; writes only its own data folder.");
    expect(markup).toContain("Lobe Icons");
  });

  test("idle says when checks happen, announces the line and offers one", () => {
    const markup = about();
    expect(markup).toContain("Agentopia checks for updates when it starts.");
    expect(markup).toContain('role="status"');
    expect(markup).toContain(">Check for updates<");
  });

  test("checking is announced and the button waits", () => {
    show({ phase: "checking" });
    const markup = about();
    expect(markup).toContain("Checking for updates…");
    expect(markup).toContain(">Check for updates<");
    expect(markup).toContain('disabled=""');
  });

  test("current says the app is up to date", () => {
    show({ phase: "current", currentVersion: "0.1.2", latestVersion: "0.1.2" });
    const markup = about();
    expect(markup).toContain("You&#x27;re up to date.");
    expect(markup).toContain(">Check for updates<");
  });

  test("an available version offers its download", () => {
    show({ phase: "available", latestVersion: "0.2.0" });
    const markup = about();
    expect(markup).toContain("Version 0.2.0 is available.");
    expect(markup).toContain(">Download update<");
  });

  test("a download reports its percentage and disables its button", () => {
    show({ phase: "downloading", latestVersion: "0.2.0", installerSize: 10_000_000, downloaded: 5_000_000 });
    const markup = about();
    expect(markup).toContain("Downloading update…");
    expect(markup).toContain("50%");
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-valuenow="50"');
    expect(markup).toContain(">Downloading…<");
    expect(markup).toContain('disabled=""');
  });

  test("a progress bar shows only while a download runs", () => {
    expect(about()).not.toContain('role="progressbar"');
    show({ phase: "downloading", latestVersion: "0.2.0", installerSize: 10_000_000, downloaded: 5_000_000 });
    expect(about()).toContain('role="progressbar"');
  });

  test("a ready version asks to restart and install", () => {
    show({ phase: "ready", latestVersion: "0.2.0" });
    const markup = about();
    expect(markup).toContain("Version 0.2.0 is ready to install.");
    expect(markup).toContain(">Restart and install<");
  });

  test("installing is announced and disables the button", () => {
    show({ phase: "applying", latestVersion: "0.2.0" });
    const markup = about();
    expect(markup).toContain("Installing…");
    expect(markup).toContain('disabled=""');
  });

  test("a failure shows the message and offers a check when nothing was downloaded", () => {
    show({ phase: "error", error: "network down", retry: "check" });
    const markup = about();
    expect(markup).toContain("network down");
    expect(markup).toContain(">Check for updates<");
  });

  test("a failed download offers another download, not a check", () => {
    show({ phase: "error", error: "network down", latestVersion: "0.2.0", retry: "download" });
    expect(about()).toContain(">Try again<");
  });

  test("a failed install offers another install", () => {
    show({ phase: "error", error: "installer failed", latestVersion: "0.2.0", retry: "apply" });
    expect(about()).toContain(">Try again<");
  });
});
