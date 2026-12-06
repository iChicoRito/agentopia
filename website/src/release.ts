/** The latest Agentopia release on GitHub, read in the visitor's browser, and the visitor's kind of computer. */
import { useEffect, useState } from "react";

export const REPO_URL = "https://github.com/iChicoRito/agentopia";
export const RELEASES_URL = `${REPO_URL}/releases`;
/** GitHub sends this to the newest release page, so it stays right even when the version lookup fails. */
export const LATEST_URL = `${RELEASES_URL}/latest`;
const API_URL = "https://api.github.com/repos/iChicoRito/agentopia/releases/latest";

export type Platform = "windows" | "mac" | "linux";
export type Visitor = Platform | "phone" | "unknown";

export const PLATFORMS: readonly { id: Platform; label: string }[] = [
  { id: "windows", label: "Windows" },
  { id: "mac", label: "Mac" },
  { id: "linux", label: "Linux" },
];

export interface Download {
  name: string;
  url: string;
  size: number;
}

export type Release =
  | { state: "loading" }
  | { state: "ready"; version: string; url: string; downloads: Partial<Record<Platform, Download>> }
  /** Nothing published yet (GitHub answers 404). */
  | { state: "none" }
  /** GitHub could not be asked (offline, rate limit): link to the latest release page without a version. */
  | { state: "offline" };

interface Asset {
  name: string;
  browser_download_url: string;
  size: number;
}

/** Installer files per system, best first. Updater files (.sig, .json, .tar.gz, .zip) match none of them. */
const FILES: Record<Platform, RegExp[]> = {
  windows: [/-setup\.exe$/i, /\.exe$/i, /\.msi$/i],
  mac: [/\.dmg$/i],
  linux: [/\.AppImage$/i, /\.deb$/i, /\.rpm$/i],
};

/** The one file to offer for each system that has one in the release. */
export function pickDownloads(assets: readonly Asset[]): Partial<Record<Platform, Download>> {
  const out: Partial<Record<Platform, Download>> = {};
  for (const { id } of PLATFORMS) {
    for (const pattern of FILES[id]) {
      const hit = assets.find((a) => pattern.test(a.name));
      if (hit) {
        out[id] = { name: hit.name, url: hit.browser_download_url, size: hit.size };
        break;
      }
    }
  }
  return out;
}

/**
 * The visitor's computer from the browser's own report. `touch`: iPads ask for the Mac site, so a "Mac" with a
 * touch screen counts as a phone or tablet.
 */
export function detectVisitor(userAgent: string, platform = "", touch = false): Visitor {
  const s = `${platform} ${userAgent}`;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(s)) return "phone";
  // Case-sensitive: "Darwin" must not read as Windows.
  if (/Windows|Win32|Win64/.test(s)) return "windows";
  if (/Mac/i.test(s)) return touch ? "phone" : "mac";
  if (/Linux|X11|CrOS/i.test(s)) return "linux";
  return "unknown";
}

export function currentVisitor(): Visitor {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return detectVisitor(nav.userAgent, nav.userAgentData?.platform ?? nav.platform ?? "", nav.maxTouchPoints > 1);
}

/**
 * Where the page's main Download button goes. Windows visitors get the installer itself (or GitHub's download page when
 * the lookup failed); everyone else, and everyone before the first release, goes to the Download section.
 */
export function mainDownload(release: Release, visitor: Visitor): { href: string; label: string } {
  if (visitor === "windows") {
    if (release.state === "ready" && release.downloads.windows) return { href: release.downloads.windows.url, label: "Download for Windows" };
    if (release.state === "offline") return { href: LATEST_URL, label: "Download for Windows" };
  }
  return { href: "#download", label: "Get Agentopia" };
}

/** "8.2 MB". */
export const formatSize = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

export async function fetchRelease(): Promise<Release> {
  try {
    const res = await fetch(API_URL, { headers: { Accept: "application/vnd.github+json" } });
    if (res.status === 404) return { state: "none" };
    if (!res.ok) return { state: "offline" };
    const body = (await res.json()) as { tag_name?: string; html_url?: string; assets?: Asset[] };
    return {
      state: "ready",
      version: String(body.tag_name ?? "").replace(/^v/i, ""),
      url: body.html_url ?? LATEST_URL,
      downloads: pickDownloads(body.assets ?? []),
    };
  } catch {
    return { state: "offline" };
  }
}

// One request per page view, shared by every section that shows the download.
let pending: Promise<Release> | null = null;

export function useRelease(): Release {
  const [release, setRelease] = useState<Release>({ state: "loading" });
  useEffect(() => {
    let live = true;
    pending ??= fetchRelease();
    void pending.then((r) => live && setRelease(r));
    return () => {
      live = false;
    };
  }, []);
  return release;
}
