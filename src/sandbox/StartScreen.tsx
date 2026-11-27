import { useEffect, useState } from "react";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { listOffices, OFFICE_LAYOUT_PREFIX } from "../ipc/backend";
import { DEFAULT_MAP } from "../office/layout";
import { MyOfficeIcon, PlusIcon } from "../ui/icons";
import { PageHeader } from "../ui/Page";
import type { OfficeFiles } from "./OfficeFiles";
import { forgetSavedOffices, NewOfficeTile, OfficeTile } from "./OfficePicker";
import { OfficeThumb } from "./OfficeThumb";

/**
 * My Office with no office open. With saved offices, the page itself lists them: a "New office" card, then a card per
 * office with its picture, name, size and type, and the Live or Ready badge; one click opens it. With none saved yet:
 * the furnished Default office as a picture of what can be built, and New office.
 */
export function StartScreen({ files, liveLayout }: { files: OfficeFiles; liveLayout: string }) {
  const [names, setNames] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Read fresh on every visit (Back from the builder included), so an office saved a moment ago is here.
  useEffect(() => {
    forgetSavedOffices();
    listOffices().then(
      (list) => setNames([...list].sort((a, b) => a.localeCompare(b))),
      (e) => {
        setError(String(e));
        setNames([]);
      },
    );
  }, []);

  // A local folder list takes a moment; showing nothing avoids a flash of the wrong screen.
  if (names === null) return null;
  if (names.length === 0) return <FirstOffice files={files} error={error} />;

  return (
    <div className="min-h-0 overflow-y-auto px-6 py-5">
      <PageHeader
        icon={MyOfficeIcon}
        title="My Office"
        description={`${names.length} ${names.length === 1 ? "office" : "offices"} saved on this computer. Open one to keep building, or start a new one.`}
      />
      <div role="group" aria-label="Saved offices" className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
        <NewOfficeTile onClick={files.newOffice} disabled={files.busy} />
        {names.map((name) => (
          <OfficeTile key={name} name={name} live={liveLayout === OFFICE_LAYOUT_PREFIX + name} onOpen={() => files.open(name)} disabled={files.busy} />
        ))}
      </div>
    </div>
  );
}

/** No office saved yet: the Default office as the picture of what can be built, one line on how, and New office. */
function FirstOffice({ files, error }: { files: OfficeFiles; error: string | null }) {
  return (
    <div className="grid min-h-0 place-items-center overflow-y-auto px-6 py-8">
      <div className="flex w-full max-w-[40rem] flex-col items-center text-center">
        <div className="w-full overflow-hidden rounded-2xl bg-office-backdrop shadow-xl ring-1 shadow-black/25 ring-foreground/10">
          <OfficeThumb map={DEFAULT_MAP} label="An example office with desks, a library, a lounge and a reception" className="h-[min(25rem,42vh)] w-full" />
        </div>
        <h2 className="mt-7 text-2xl font-semibold tracking-tight text-balance text-foreground">Create your first office</h2>
        <p className="mt-2 max-w-md text-sm text-pretty text-muted-foreground">
          Start from an office type and size, then paint floors and walls, place furniture and mark the rooms. Your agents can work in it once its five rooms are marked.
        </p>
        <Button type="button" size="lg" className="mt-6" onClick={files.newOffice} disabled={files.busy}>
          <PlusIcon aria-hidden />
          New office
        </Button>
        {error && (
          <Alert variant="destructive" className="mt-4 text-left text-sm wrap-anywhere">
            The saved offices could not be read: {error}
          </Alert>
        )}
      </div>
    </div>
  );
}
