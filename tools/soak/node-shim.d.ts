// Types for the Node API the soak driver uses (no @types/node; node:process is in tools/pixel-art/node-shim.d.ts).
declare module "node:net" {
  interface Socket {
    on(event: "connect", cb: () => void): Socket;
    on(event: "error", cb: (e: Error) => void): Socket;
    on(event: "close", cb: (hadError: boolean) => void): Socket;
    end(data: string): void;
  }
  export function connect(path: string): Socket;
}
