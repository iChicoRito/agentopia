import { describe, expect, it } from "vitest";
import { detectVisitor, LATEST_URL, mainDownload, pickDownloads, type Release } from "./release";

const asset = (name: string, size = 1) => ({ name, browser_download_url: `https://example.test/${name}`, size });

describe("pickDownloads", () => {
  it("offers only systems that have an installer", () => {
    const got = pickDownloads([asset("Agentopia_0.1.0_x64-setup.exe", 8_200_000), asset("latest.json"), asset("Agentopia_0.1.0_x64-setup.exe.sig")]);
    expect(Object.keys(got)).toEqual(["windows"]);
    expect(got.windows?.name).toBe("Agentopia_0.1.0_x64-setup.exe");
  });

  it("prefers the setup exe over an msi, and finds Mac and Linux files", () => {
    const got = pickDownloads([asset("Agentopia_0.2.0_x64_en-US.msi"), asset("Agentopia_0.2.0_x64-setup.exe"), asset("Agentopia_0.2.0_aarch64.dmg"), asset("Agentopia.app.tar.gz"), asset("agentopia_0.2.0_amd64.AppImage")]);
    expect(got.windows?.name).toBe("Agentopia_0.2.0_x64-setup.exe");
    expect(got.mac?.name).toBe("Agentopia_0.2.0_aarch64.dmg");
    expect(got.linux?.name).toBe("agentopia_0.2.0_amd64.AppImage");
  });

  it("offers nothing for an empty release", () => {
    expect(pickDownloads([])).toEqual({});
  });
});

describe("detectVisitor", () => {
  it.each([
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", "", false, "windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", "", false, "mac"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", "", true, "phone"],
    ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", "", false, "linux"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", "", true, "phone"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", "", true, "phone"],
    ["Mozilla/5.0 AppleWebKit/537.36 Chrome/131.0", "Windows", false, "windows"],
    ["CFNetwork/1490.0.4 Darwin/23.2.0", "", false, "unknown"],
    ["", "", false, "unknown"],
  ])("%s / %s -> %s", (ua, platform, touch, want) => {
    expect(detectVisitor(ua, platform, touch)).toBe(want);
  });
});

describe("mainDownload", () => {
  const ready: Release = { state: "ready", version: "0.1.0", url: "https://example.test/r", downloads: { windows: { name: "a-setup.exe", url: "https://example.test/a-setup.exe", size: 1 } } };

  it("gives Windows visitors the installer", () => {
    expect(mainDownload(ready, "windows")).toEqual({ href: "https://example.test/a-setup.exe", label: "Download for Windows" });
  });

  it("sends Windows visitors to GitHub when the lookup failed", () => {
    expect(mainDownload({ state: "offline" }, "windows").href).toBe(LATEST_URL);
  });

  it("sends everyone else, and everyone before a release, to the Download section", () => {
    expect(mainDownload(ready, "mac").href).toBe("#download");
    expect(mainDownload(ready, "phone").href).toBe("#download");
    expect(mainDownload({ state: "none" }, "windows").href).toBe("#download");
    expect(mainDownload({ state: "ready", version: "0.2.0", url: "", downloads: {} }, "windows").href).toBe("#download");
  });
});
