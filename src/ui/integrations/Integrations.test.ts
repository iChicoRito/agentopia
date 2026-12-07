import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { HookInfo, InstallCommand, Integration, ProductStatus } from "../../ipc/backend";
import { view } from "../../test/fixtures";
import type { Harness } from "../../types/agent";
import { integrationRows, integrationSections, type IntegrationRow } from "../integrationRows";
import { IntegrationsView } from "../Integrations";
import { IntegrationCard } from "./IntegrationCard";
import { MissingCard } from "./MissingCard";
import { ProductCatalog } from "./ProductCatalog";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => undefined) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

const noop = () => {};

const command = (over: Partial<InstallCommand>): InstallCommand => ({
  os: "windows",
  shell: "powershell",
  command: "irm https://example.com/install.ps1 | iex",
  needs: null,
  sourceUrl: "https://example.com/docs",
  ...over,
});

const hooks = (over: Partial<HookInfo> = {}): HookInfo => ({
  file: "C:/Users/u/.codex/hooks.json",
  state: "not_installed",
  missing: [],
  relayPresent: true,
  lastHookMs: null,
  ...over,
});

const integration = (over: Partial<Integration> & Pick<Integration, "harness">): Integration => ({
  kind: "cli",
  status: "detected",
  evidence: [],
  lookedIn: ["PATH", "C:\\Users\\u\\.local\\bin"],
  programs: [],
  commands: [],
  guideUrl: null,
  note: null,
  found: [],
  program: null,
  monitoring: "passive",
  running: 0,
  lastEventMs: null,
  hooks: null,
  enabled: true,
  ...over,
});

const integrations: Integration[] = [
  integration({
    harness: "claude_code",
    status: "detected",
    evidence: [
      { path: "C:\\Users\\u\\.local\\bin\\claude.exe", kind: "program" },
      { path: "C:\\Users\\u\\.claude", kind: "config" },
    ],
    program: "C:\\Users\\u\\.local\\bin\\claude.exe",
    programs: ["claude"],
    running: 2,
    lastEventMs: 970_000,
  }),
  integration({
    harness: "codex",
    status: "files_found_only",
    evidence: [{ path: "C:\\Users\\u\\.codex", kind: "config" }],
    programs: ["codex"],
    commands: [
      command({ os: "windows", shell: "powershell", command: "powershell -c \"irm https://example.com/codex.ps1 | iex\"" }),
      command({ os: "macos", shell: "terminal", command: "curl -fsSL https://example.com/codex.sh | sh", sourceUrl: "https://example.com/codex" }),
    ],
    hooks: hooks(),
  }),
  integration({
    harness: "open_code",
    status: "detected",
    evidence: [{ path: "C:\\Users\\u\\AppData\\Roaming\\npm\\opencode.cmd", kind: "program" }],
    programs: ["opencode"],
    hooks: hooks({ file: "C:/Users/u/.config/opencode/plugins/agentic-office.js" }),
  }),
  integration({
    harness: "gemini_cli",
    status: "not_detected",
    lookedIn: ["PATH"],
    programs: ["gemini"],
    guideUrl: "https://geminicli.com/docs/get-started/installation/",
  }),
  integration({ harness: "generic", kind: null, status: null, found: ["aider"], lookedIn: [] }),
];

const product = (over: Partial<ProductStatus>): ProductStatus => ({
  id: "dsh",
  name: "DeepSeek Harness CLI",
  kind: "cli",
  status: "not_detected",
  evidence: [],
  lookedIn: ["PATH"],
  programs: [],
  commands: [],
  downloads: [],
  guideUrl: null,
  note: null,
  found: [],
  program: null,
  running: 0,
  harness: "generic",
  ...over,
});

const products: ProductStatus[] = [
  product({
    id: "antigravity_cli",
    name: "Antigravity CLI",
    kind: "cli",
    programs: ["agy"],
    commands: [
      command({ os: "windows", shell: "powershell", command: "irm https://example.com/agy.ps1 | iex" }),
      command({ os: "macos", shell: "terminal", command: "curl -fsSL https://example.com/agy.sh | bash" }),
    ],
  }),
  product({
    id: "dsh_tui",
    name: "DeepSeek TUI (dsh-tui)",
    kind: "tui",
    status: "detected",
    programs: ["dsh-tui", "dst"],
    evidence: [{ path: "C:\\Users\\u\\AppData\\Roaming\\npm\\node_modules\\@deepseek-harness-tui\\dsh-tui", kind: "package" }],
    commands: [command({ os: "windows", shell: "cmd", command: "npm install -g @deepseek-harness-tui/dsh-tui" })],
  }),
  product({
    id: "command_code",
    name: "Command Code",
    kind: "cli",
    status: "files_found_only",
    programs: ["cmdc", "command-code"],
    evidence: [{ path: "C:\\Users\\u\\AppData\\Roaming\\npm\\node_modules\\command-code", kind: "package" }],
    commands: [command({ os: "windows", shell: "cmd", command: "npm i -g command-code@latest" })],
  }),
  product({
    id: "antigravity",
    name: "Antigravity",
    kind: "desktop",
    programs: ["Antigravity.exe"],
    downloads: [
      { os: "windows", url: "https://example.com/antigravity", requirements: null },
      { os: "macos", url: "https://example.com/antigravity", requirements: "Apple Silicon" },
    ],
  }),
  product({
    id: "deepseek_desktop",
    name: "DeepSeek Harness Desktop",
    kind: "desktop",
    status: "files_found_only",
    programs: ["DeepSeek.exe"],
    evidence: [{ path: "C:\\Users\\u\\AppData\\Local\\Packages\\DeepSeek", kind: "data" }],
    downloads: [{ os: "windows", url: "https://example.com/deepseek", requirements: "Windows 11 22H2+" }],
  }),
  product({
    id: "hermes_desktop",
    name: "Hermes Desktop",
    kind: "desktop",
    status: "detected",
    programs: ["Hermes.exe"],
    guideUrl: "https://example.com/hermes-support",
    evidence: [
      { path: "AppX:NousResearchInc.HermesAgent_sznbd6dv1j3v4", kind: "appx" },
      { path: "C:\\Users\\u\\AppData\\Local\\hermes", kind: "data" },
    ],
    downloads: [
      { os: "windows", url: "https://example.com/hermes", requirements: "Windows 11 22H2+" },
      { os: "macos", url: "https://example.com/hermes", requirements: "macOS 13+, Apple Silicon" },
    ],
  }),
];

const rows = integrationRows(integrations, [view("a", { state: "coding" })], []);
const sections = integrationSections(rows, products);
const otherTools = sections.otherTools!;
const claudeRow = rows.find((row) => row.harness === "claude_code")!;
const codexRow = rows.find((row) => row.harness === "codex")!;

const card = (row: IntegrationRow, expanded = false) =>
  renderToStaticMarkup(
    createElement(IntegrationCard, {
      row,
      now: 1_000_000,
      expanded,
      anySetup: false,
      setupAction: null,
      onToggle: noop,
      onSetup: noop,
      onSetupDone: noop,
      onChanged: noop,
    }),
  );

const markup = renderToStaticMarkup(
  createElement(IntegrationsView, {
    sections,
    now: 1_000_000,
    expanded: new Set<Harness>(),
    setup: null,
    onToggle: noop,
    onSetup: noop,
    onSetupDone: noop,
    onChanged: noop,
  }),
);

describe("the Integrations page", () => {
  test("has the two headings, with Other tools last in CLI-Based Harnesses", () => {
    const cli = markup.indexOf("CLI-Based Harnesses");
    const desktop = markup.indexOf("Desktop Applications");
    expect(cli).toBeGreaterThan(-1);
    expect(desktop).toBeGreaterThan(cli);
    const other = markup.indexOf(">Other tools<");
    expect(other).toBeGreaterThan(markup.indexOf(">Command Code<"));
    expect(other).toBeLessThan(desktop);
    expect(markup).toContain("Antigravity CLI");
    expect(markup).toContain("DeepSeek TUI (dsh-tui)");
    expect(markup).toContain(">TUI<");
    expect(markup).toContain(">CLI<");
    expect(markup).toContain(">Desktop<");
  });

  test("places each section description directly under its heading", () => {
    expect(markup.indexOf("CLI-Based Harnesses")).toBeLessThan(markup.indexOf("Terminal tools. Copy a command"));
    expect(markup.indexOf("Desktop Applications")).toBeLessThan(markup.indexOf("Desktop apps. Download opens"));
  });

  test("orders each list detected first, then files-only, then missing", () => {
    const at = (label: string) => markup.indexOf(`aria-label="Details for ${label}"`);
    expect(at("Claude Code")).toBeGreaterThan(-1);
    expect(at("Claude Code")).toBeLessThan(at("OpenCode"));
    expect(at("OpenCode")).toBeLessThan(at("Codex"));
    expect(at("Codex")).toBeLessThan(at("Gemini CLI"));
    expect(at("DeepSeek TUI (dsh-tui)")).toBeLessThan(at("Command Code"));
    expect(at("Command Code")).toBeLessThan(at("Antigravity CLI"));
    expect(at("Hermes Desktop")).toBeLessThan(at("DeepSeek Harness Desktop"));
    expect(at("DeepSeek Harness Desktop")).toBeLessThan(at("Antigravity"));
  });

  test("offers no way to run an installer, and keeps Copy for undetected terminal rows", () => {
    expect(markup).not.toMatch(/>\s*Install\s*</);
    expect(markup).not.toContain("Install again");
    expect(markup).not.toContain("Installing…");
    expect(markup).not.toContain('aria-label="Install');
    expect(markup).toContain("Copy Windows PowerShell command (Codex)");
    expect(markup).toContain("Copy Windows PowerShell command (Antigravity CLI)");
    expect(markup).toContain("Copy Windows Command Prompt command (Command Code)");
  });

  test("keeps an undetected terminal row's Copy on the row face, outside the collapsed details", () => {
    const copy = markup.indexOf("Copy Windows PowerShell command (Antigravity CLI)");
    const panel = markup.indexOf('id="product-details-antigravity_cli"');
    expect(copy).toBeGreaterThan(-1);
    expect(panel).toBeGreaterThan(-1);
    expect(copy).toBeLessThan(panel);
  });

  test("renders a vendor command as one non-wrapping line with Copy after the text", () => {
    const row = renderToStaticMarkup(createElement(ProductCatalog, { products: [products[0]] }));
    const code = row.indexOf("irm https://example.com/agy.ps1 | iex");
    const copy = row.indexOf("Copy Windows PowerShell command (Antigravity CLI)");
    expect(code).toBeGreaterThan(-1);
    expect(copy).toBeGreaterThan(code);
    expect(row).toContain("whitespace-nowrap");
    expect(row).not.toContain("break-all");
    expect(row).toContain("Source: https://example.com/docs");
  });

  test("labels each OS and shell block and keeps the Mac reference behind a collapsed disclosure", () => {
    expect(markup).toContain("Windows · PowerShell");
    expect(markup).toContain("macOS · Terminal");
    expect(markup).toContain("On a Mac");
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain('aria-controls="install-mac-codex"');
    expect(markup).toContain('id="install-mac-codex"');
    expect(markup).toContain("Agentopia runs on Windows and cannot detect macOS installs.");
    expect(markup).toContain("curl -fsSL https://example.com/codex.sh | sh");
    expect(markup).toContain("Setup guide: https://example.com/hermes-support");
    expect(markup).not.toContain("<a ");
  });

  test("shows Download only for a desktop app without a proven install, and never for terminal rows", () => {
    expect(markup).toContain('aria-label="Download Antigravity for Windows"');
    expect(markup).toContain('aria-label="Download DeepSeek Harness Desktop for Windows"');
    expect(markup).not.toContain('aria-label="Download Hermes Desktop for Windows"');
    expect(markup).not.toContain('aria-label="Download Codex for Windows"');
    expect(markup).not.toContain('aria-label="Download Antigravity CLI for Windows"');
    expect(markup).not.toContain('aria-label="Download Hermes Desktop for macOS reference"');
    expect(markup).toContain('aria-label="Download Antigravity for macOS reference"');
    expect(markup).toContain("Apple Silicon");
  });

  test("shows the installation verdict, keeps Follow separate and leaves Other tools without a verdict", () => {
    expect(markup).toContain("Detected");
    expect(markup).toContain("Files found only");
    expect(markup).toContain("Not detected");
    expect(markup).toContain("Follow");
    const otherCard = renderToStaticMarkup(
      createElement(IntegrationCard, {
        row: otherTools,
        now: 1_000_000,
        expanded: false,
        anySetup: false,
        setupAction: null,
        onToggle: noop,
        onSetup: noop,
        onSetupDone: noop,
        onChanged: noop,
      }),
    );
    expect(otherCard).toContain("Follow");
    expect(otherCard).not.toContain("Detected");
    expect(otherCard).not.toMatch(/>\s*Install\s*</);
  });

  test("a missing harness shows its status once and keeps its guidance", () => {
    const gemini = rows.find((row) => row.harness === "gemini_cli")!;
    const missing = renderToStaticMarkup(
      createElement(MissingCard, {
        row: gemini,
        now: 1_000_000,
        expanded: false,
        onToggle: noop,
        onChanged: noop,
      }),
    );
    expect(missing).toContain("Not detected");
    expect(missing).not.toContain("Not detected on this computer");
    expect(missing).toContain("Setup guide: https://geminicli.com/docs/get-started/installation/");
    expect(missing).toContain('aria-label="Details for Gemini CLI"');
  });

  test("keeps executable, package and config evidence visibly separate", () => {
    expect(markup).toContain(">Program<");
    expect(markup).toContain(">npm global folder<");
    expect(markup).toContain(">Package registration<");
    expect(markup).toContain(">Config folders<");
    expect(markup).toContain(">Store data<");
  });

  test("prints Store packages readably and never the raw AppX family", () => {
    expect(markup).toContain("Microsoft Store package (NousResearchInc.HermesAgent)");
    expect(markup).not.toContain("AppX:");
  });

  test("names Pi's installer layout and npm's global folder instead of implying vendor defaults", () => {
    const pi = renderToStaticMarkup(
      createElement(ProductCatalog, {
        products: [
          product({
            id: "pi",
            name: "Pi",
            kind: "cli",
            status: "detected",
            programs: ["pi"],
            evidence: [{ path: "C:\\Users\\u\\.pi\\agent\\bin\\pi-launcher.js", kind: "program" }],
          }),
        ],
      }),
    );
    expect(pi).toContain(">Pi installer layout<");
    const npm = renderToStaticMarkup(
      createElement(ProductCatalog, {
        products: [
          product({
            id: "dsh",
            name: "DeepSeek Harness CLI",
            kind: "cli",
            status: "detected",
            evidence: [{ path: "C:\\Users\\u\\AppData\\Roaming\\npm\\node_modules\\@deepseek-ai\\dsh", kind: "package" }],
          }),
        ],
      }),
    );
    expect(npm).toContain(">npm global folder<");
  });

  test("puts locator help in the details: the OS lookup, the checked locations and the PATH restart", () => {
    expect(markup).toContain("Get-Command codex -ErrorAction SilentlyContinue");
    expect(markup).toContain("Get-Command cmdc -ErrorAction SilentlyContinue");
    expect(markup).toContain("Get-Command command-code -ErrorAction SilentlyContinue");
    expect(markup).not.toContain("Get-Command commandcode");
    expect(markup).toContain("Places Agentopia checked on this computer (not vendor defaults):");
    expect(markup).toContain("C:\\Users\\u\\.codex");
    expect(markup).toContain("add that folder to your user PATH and restart Agentopia");
    expect(markup).toContain("Installed apps");
    expect(markup).toContain("Finder → Applications");
    expect(markup).toContain("which gemini");
  });

  test("a harness keeps its live-update status on the card face, not only in Details", () => {
    const html = card(codexRow);
    const faceAt = html.indexOf("Live updates not set up");
    const detailsAt = html.indexOf('id="integration-details-codex"');
    expect(faceAt).toBeGreaterThan(-1);
    expect(detailsAt).toBeGreaterThan(-1);
    expect(faceAt).toBeLessThan(detailsAt);
  });

  test("keeps the existing Follow, live-update and plugin controls", () => {
    expect(markup).toContain("Live updates: not set up");
    expect(markup).toContain("Set up live updates…");
    expect(markup).toContain("Plugin: not set up");
    expect(markup).toContain("Set up the plugin…");
    expect(markup).toContain('aria-label="Details for Codex"');
  });

  test("an undetected TUI row offers Copy but never Install", async () => {
    const tui = renderToStaticMarkup(
      createElement(ProductCatalog, {
        products: [
          product({
            id: "dsh_tui",
            name: "DeepSeek TUI (dsh-tui)",
            kind: "tui",
            programs: ["dsh-tui", "dst"],
            commands: [command({ os: "windows", shell: "cmd", command: "npm install -g @deepseek-harness-tui/dsh-tui" })],
          }),
        ],
      }),
    );
    expect(tui).toContain(">TUI<");
    expect(tui).toContain("Copy Windows Command Prompt command");
    expect(tui).not.toMatch(/>\s*Install\s*</);
    expect(tui).not.toContain('aria-label="Install');
    expect(tui).not.toContain("Install again");
    const backend = await import("../../ipc/backend");
    expect("installProduct" in backend).toBe(false);
    expect("installHarness" in backend).toBe(false);
  });

  test("a desktop row offers its download and never Copy", () => {
    const desktop = renderToStaticMarkup(
      createElement(ProductCatalog, {
        products: [
          product({
            id: "antigravity",
            name: "Antigravity",
            kind: "desktop",
            programs: ["Antigravity.exe"],
            commands: [command({ os: "windows" })],
            downloads: [{ os: "windows", url: "https://example.com/antigravity", requirements: null }],
          }),
        ],
      }),
    );
    expect(desktop).toContain('aria-label="Download Antigravity for Windows"');
    expect(desktop).not.toContain("Copy");
    expect(desktop).not.toMatch(/>\s*Install\s*</);
  });

  test("a detected harness hides its command even when the catalog carries one", () => {
    const detected = card({ ...claudeRow, commands: [command({})] });
    expect(detected).not.toContain("Copy");
    expect(detected).not.toMatch(/>\s*Install\s*</);
  });

  test("a detected harness keeps running, live-agent and last-event data and Follow", () => {
    const detected = card(claudeRow);
    expect(detected).toContain("2 running");
    expect(detected).toContain("1 agent");
    expect(detected).toContain("30 s ago");
    expect(detected).toContain("Follow");
  });

  test("a config-only harness keeps Follow, its live-update status and Copy", () => {
    const filesOnly = card(codexRow, true);
    expect(filesOnly).toContain("Follow");
    expect(filesOnly).toContain("Live updates: not set up");
    expect(filesOnly).toContain("Copy Windows PowerShell command (Codex)");
  });

  test("detected and files-only rows keep their evidence apart", () => {
    const detected = card(claudeRow);
    expect(detected).toContain(">Program<");
    expect(detected).toContain("C:\\Users\\u\\.local\\bin\\claude.exe");
    const filesOnly = card(codexRow);
    expect(filesOnly).toContain(">Config folders<");
    expect(filesOnly).toContain("C:\\Users\\u\\.codex");
    expect(filesOnly).not.toContain(">Program<");
  });
});
