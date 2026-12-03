import type { ProductStatus } from "../../ipc/backend";
import { HARNESS_LABELS } from "../palette";

/** Where this product's agents appear, if anywhere. A product row never owns an agent count. */
export function productSource(product: ProductStatus): string {
  return product.harness
    ? `Agents appear in ${HARNESS_LABELS[product.harness] ?? product.harness}`
    : "Presence only, no agent stream";
}

/** The one action a catalog row offers: a copy-ready command install, or a download page. */
export function productAction(product: ProductStatus): "install" | "download" | null {
  if (product.install?.kind === "command") return "install";
  if (product.install?.kind === "download") return "download";
  return null;
}

/** A command install is offered only while missing and with its prerequisite present. */
export function productCanInstall(product: ProductStatus): boolean {
  return productAction(product) === "install" && !product.installed && product.install?.kind === "command" && product.install.needs === null;
}
