// Types for the Node APIs the audio tool uses (no @types/node; the project adds no dependencies).
// The node:fs and node:process modules merge with tools/pixel-art/node-shim.d.ts.
declare module "node:fs" {
  export function statSync(path: string): { size: number; mtimeMs: number };
  export function rmSync(path: string, options?: { force?: boolean }): void;
  export function existsSync(path: string): boolean;
}
declare module "node:path" {
  export function join(...parts: string[]): string;
  export function basename(path: string, suffix?: string): string;
}
declare module "node:url" {
  export function fileURLToPath(url: URL | string): string;
}
declare module "node:child_process" {
  export function execFileSync(
    file: string,
    args: readonly string[],
    options?: { stdio?: "ignore" | "pipe" | "inherit" | Array<"ignore" | "pipe" | "inherit">; encoding?: string },
  ): string;
}
