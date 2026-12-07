import type { DownloadEntry, InstallOs, ProductStatus } from "../../ipc/backend";
import { HARNESS_LABELS } from "../palette";

/** Where this product's agents appear, if anywhere. A product row never owns an agent count. */
export function productSource(product: ProductStatus): string {
  return product.harness
    ? `Agents appear in ${HARNESS_LABELS[product.harness] ?? product.harness}`
    : "Presence only, no agent stream";
}

/** The verified download for one platform, or null when the catalog has none for it. */
export function downloadFor(product: ProductStatus, os: InstallOs): DownloadEntry | null {
  return product.downloads.find((download) => download.os === os) ?? null;
}

/** Download is offered only for a desktop row whose installation is not proven, and only where a Windows entry exists. */
export function canDownload(product: ProductStatus): boolean {
  return product.kind === "desktop" && product.status !== "detected" && downloadFor(product, "windows") !== null;
}
