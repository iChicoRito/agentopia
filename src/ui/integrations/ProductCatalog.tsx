import { useState } from "react";
import { Button } from "../../components/ui/button";
import type { ProductStatus } from "../../ipc/backend";
import { installProduct, openProductDownload } from "../../ipc/backend";
import { playUi } from "../../sound/ui";
import { HarnessAvatar } from "./pieces";
import { productAction, productCanInstall, productSource } from "./productRows";

const KIND_LABEL = { cli: "CLI", desktop: "Desktop", tui: "TUI" } as const;

/** One compact catalog row: install evidence, process presence, and the one static install action. */
function ProductRow({ product, onChanged }: { product: ProductStatus; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [launched, setLaunched] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const command = product.install?.kind === "command" ? product.install.command : null;
  const download = product.install?.kind === "download" ? product.install.url : null;
  const needs = !product.installed && product.install?.kind === "command" ? product.install.needs : null;
  const action = productAction(product);
  const source = productSource(product);
  const missing = !product.installed;
  const copyLabel = copied ? "Copied" : "Copy";
  const installLabel = busy ? "Installing…" : launched ? "Install again" : "Install";
  const downloadLabel = busy ? "Opening…" : "Download";

  const copy = () => {
    if (!command) return;
    setError(null);
    navigator.clipboard.writeText(command).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1_500);
      },
      () => setError("Could not copy the command."),
    );
  };

  const run = (action: () => Promise<void>, markLaunched = false) => {
    setBusy(true);
    setError(null);
    playUi("busy");
    action()
      .then(() => {
        if (markLaunched) setLaunched(true);
        playUi("success");
        onChanged();
      })
      .catch((e) => {
        setError(String(e));
        playUi("error");
      })
      .finally(() => setBusy(false));
  };

  return (
    <li className="grid gap-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center sm:gap-4">
      <div className="flex min-w-0 items-start gap-2.5">
        <HarnessAvatar name={product.name} muted={!product.installed} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate text-sm font-semibold text-foreground">{product.name}</span>
            <span className="rounded border px-1.5 text-[10px] leading-4 text-muted-foreground">{KIND_LABEL[product.kind]}</span>
            <span className={product.installed ? "text-[11px] text-positive" : "text-[11px] text-muted-foreground"}>
              {product.installed ? "Found" : "Not installed"}
            </span>
            {product.running > 0 && (
              <span className="text-[11px] text-muted-foreground">
                {product.running} running
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground" title={product.found.join("\n")}>
            {source}
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
        {missing && command && (
          <code className="min-w-0 max-w-full flex-1 rounded bg-muted/70 px-2 py-1 font-mono text-[11px] break-all whitespace-pre-wrap text-foreground sm:max-w-72">
            {command}
          </code>
        )}
        {missing && needs && <span className="text-[11px] text-muted-foreground">Needs Node.js first: https://nodejs.org</span>}
        {missing && command && (
          <>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-label={`${copyLabel} (${product.name}) install command`}
              onClick={copy}
            >
              {copyLabel}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={busy || !productCanInstall(product)}
              aria-label={`${installLabel} (${product.name})`}
              onClick={() => run(() => installProduct(product.id), true)}
            >
              {installLabel}
            </Button>
          </>
        )}
        {missing && action === "download" && download && (
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={busy}
            title={download}
            aria-label={`${downloadLabel} (${product.name})`}
            onClick={() => run(() => openProductDownload(product.id))}
          >
            {downloadLabel}
          </Button>
        )}
        {missing && launched && (
          <span role="status" className="min-w-0 text-xs wrap-anywhere text-muted-foreground">
            Installing in a separate window. This page updates when it finishes.
          </span>
        )}
        {error && (
          <span role="status" className="min-w-0 text-xs wrap-anywhere text-muted-foreground">
            {error}
          </span>
        )}
      </div>
    </li>
  );
}

/** Desktop apps and extra CLIs, kept apart from the four harness cards. */
export function ProductCatalog({ products, onChanged }: { products: ProductStatus[]; onChanged: () => void }) {
  if (products.length === 0) return null;
  return (
    <section className="mt-5" aria-labelledby="product-catalog-title">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="product-catalog-title" className="text-xs font-medium text-muted-foreground">
          Desktop apps and more tools
        </h3>
        <p className="text-[11px] text-muted-foreground">
          Installation and process presence. Agents appear in the card named beside them.
        </p>
      </div>
      <ul className="divide-y rounded-lg border bg-card/60">
        {products.map((p) => (
          <ProductRow key={p.id} product={p} onChanged={onChanged} />
        ))}
      </ul>
    </section>
  );
}
