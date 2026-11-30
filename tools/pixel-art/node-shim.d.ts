// Types for the few Node APIs the art tool uses (no @types/node; the project adds no dependencies).
declare module "node:zlib" {
  export function deflateSync(data: Uint8Array, options?: { level?: number }): Uint8Array;
  export function inflateSync(data: Uint8Array): Uint8Array;
  export function crc32(data: Uint8Array, value?: number): number;
}
declare module "node:fs" {
  export function writeFileSync(path: URL | string, data: Uint8Array | string): void;
  export function mkdirSync(path: URL | string, options?: { recursive?: boolean }): void;
  export function readFileSync(path: URL | string): Uint8Array;
  export function readdirSync(path: URL | string): string[];
}
declare module "node:process" {
  const process: { argv: string[]; exitCode?: number };
  export default process;
}
