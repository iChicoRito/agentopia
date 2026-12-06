// Loads the staged office assets once per render, with Remotion's delayRender gate.
import {useEffect, useState} from "react";
import {cancelRender, continueRender, delayRender, staticFile} from "remotion";
import {loadOfficeAssets} from "./loadOffice.ts";
import type {OfficeAssets} from "./types.ts";

let cache: Promise<OfficeAssets> | null = null;

function load(): Promise<OfficeAssets> {
  const fetchJson = async (path: string) => {
    const response = await fetch(staticFile(path));
    if (!response.ok) throw new Error(`could not read ${path}: ${response.status}`);
    return response.json();
  };
  return loadOfficeAssets((path) => staticFile(path), fetchJson);
}

export function useOfficeAssets(): OfficeAssets | null {
  const [assets, setAssets] = useState<OfficeAssets | null>(null);
  const [handle] = useState(() => delayRender("office assets"));
  useEffect(() => {
    let alive = true;
    let released = false;
    const finish = () => {
      if (released) return;
      released = true;
      continueRender(handle);
    };
    cache ??= load().catch((error) => {
      cache = null;
      throw error;
    });
    cache.then(
      (value) => {
        if (!alive) return;
        setAssets(value);
        finish();
      },
      (error) => {
        // Always cancel, even after unmount: the handle must not stay open.
        if (!released) {
          released = true;
          cancelRender(error);
        }
      },
    );
    return () => {
      alive = false;
      finish();
    };
  }, [handle]);
  return assets;
}
