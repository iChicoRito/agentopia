import { cn } from "cn";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import type { InstallOs, ProductStatus } from "../../ipc/backend";
import { openProductDownload } from "../../ipc/backend";
import { playUi } from "../../sound/ui";
import { ChevronDownIcon } from "../icons";
import { InstallBlock } from "./InstallBlock";
import { Block, DetailsToggle, evidenceGroups, HarnessAvatar, KindTag, LocatorHelp, PathList, StatusPill } from "./pieces";
import { canDownload, downloadFor, productSource } from "./productRows";

/** One catalog row: name, kind and verdict on line one, where its agents appear on line two, and one copyable command line when it has one. */
function ProductRow({ product }: { product: ProductStatus }) {
  const [expanded, setExpanded] = useState(false);
  const [macOpen, setMacOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const source = productSource(product);
  const desktop = product.kind === "desktop";
  const windowsDownload = downloadFor(product, "windows");
  const macDownload = downloadFor(product, "macos");
  const showDownload = canDownload(product);
  const showMacDownload = desktop && product.status !== "detected" && macDownload !== null;
  const showCommands = !desktop && product.status !== "detected" && (product.commands.length > 0 || product.guideUrl !== null || product.note !== null);
  const showLocator = product.status !== "detected";
  const evidence = evidenceGroups(product.evidence);
  const showGuide = desktop && (product.guideUrl !== null || product.note !== null);
  const canExpand = evidence.length > 0 || showLocator || showMacDownload || showGuide;
  const detailsId = `product-details-${product.id}`;
  const macId = `product-mac-${product.id}`;

  const openDownload = (os: InstallOs) => {
    setBusy(true);
    setError(null);
    playUi("busy");
    openProductDownload(product.id, os === "macos" ? "macos" : null)
      .then(() => playUi("success"), (e) => {
        setError(String(e));
        playUi("error");
      })
      .finally(() => setBusy(false));
  };

  return (
    <li className="grid gap-2 px-3.5 py-2.5">
      <div className="flex min-w-0 items-start gap-2.5">
        <HarnessAvatar productId={product.id} muted={product.status !== "detected"} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate text-sm font-semibold text-foreground">{product.name}</span>
            <KindTag kind={product.kind} />
            <StatusPill status={product.status} />
            {product.running > 0 && <span className="shrink-0 text-[11px] text-muted-foreground">{product.running} running</span>}
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-1.5">
            <p className="min-w-0 truncate text-xs text-muted-foreground" title={product.found.join("\n")}>
              {source}
            </p>
            {showDownload && windowsDownload?.requirements && (
              <span className="shrink-0 text-[11px] text-muted-foreground" title={windowsDownload.requirements}>
                · {windowsDownload.requirements}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {showDownload && windowsDownload && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={busy}
              title={windowsDownload.url}
              aria-label={`Download ${product.name} for Windows`}
              onClick={() => openDownload("windows")}
            >
              {busy ? "Opening…" : "Download"}
            </Button>
          )}
          {canExpand && <DetailsToggle name={product.name} expanded={expanded} controls={detailsId} onToggle={() => setExpanded((open) => !open)} />}
        </div>
      </div>

      {error && (
        <span role="status" className="pl-[2.625rem] text-xs wrap-anywhere text-muted-foreground">
          {error}
        </span>
      )}

      {showCommands && (
        <div className="pl-[2.625rem]">
          <InstallBlock row={product} id={product.id} />
        </div>
      )}

      {canExpand && (
        <div id={detailsId} className={cn("grid gap-4 border-t pt-2", !expanded && "hidden")}>
          {evidence.map((group) => (
            <Block key={group.label} label={group.label}>
              <PathList label={group.label} items={group.paths} />
            </Block>
          ))}
          {showLocator && (
            <Block label="Find an existing install">
              <LocatorHelp kind={product.kind} names={product.programs} lookedIn={product.lookedIn} />
            </Block>
          )}
          {showGuide && (
            <div className="grid gap-1 text-[11px] leading-4 wrap-anywhere text-muted-foreground">
              {product.guideUrl && <p>Setup guide: {product.guideUrl}</p>}
              {product.note && <p>{product.note}</p>}
            </div>
          )}
          {showMacDownload && macDownload && (
            <div className="min-w-0">
              <button
                type="button"
                aria-expanded={macOpen}
                aria-controls={macId}
                onClick={() => setMacOpen((open) => !open)}
                className="inline-flex items-center gap-1 rounded-sm text-[11px] font-medium text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                On a Mac
                <ChevronDownIcon aria-hidden className={cn("size-3 transition-transform", macOpen && "rotate-180")} />
              </button>
              <div id={macId} className={cn("mt-1 grid gap-2 border-t pt-2", !macOpen && "hidden")}>
                <p className="text-[11px] leading-4 text-muted-foreground">
                  Agentopia runs on Windows and cannot detect macOS installs. These are reference instructions for your Mac.
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    disabled={busy}
                    title={macDownload.url}
                    aria-label={`Download ${product.name} for macOS reference`}
                    onClick={() => openDownload("macos")}
                  >
                    Download for Mac
                  </Button>
                  {macDownload.requirements && (
                    <span className="text-[11px] leading-4 text-muted-foreground">{macDownload.requirements}</span>
                  )}
                </div>
                <p className="text-[11px] leading-4 text-muted-foreground">On a Mac, look in Finder → Applications.</p>
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** The catalog rows for one page section; Integrations supplies the heading and the row order. */
export function ProductCatalog({ products }: { products: ProductStatus[] }) {
  if (products.length === 0) return null;
  return (
    <ul className="divide-y rounded-lg border bg-card/60">
      {products.map((product) => (
        <ProductRow key={product.id} product={product} />
      ))}
    </ul>
  );
}
