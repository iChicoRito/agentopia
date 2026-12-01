import { useState } from "react";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { setGenericSignatures } from "../../ipc/backend";
import { playUi } from "../../sound/ui";

/** The program names whose running processes show as presence-only agents (Other tools). */
export function SignatureEditor({
  names,
  onSaved,
}: {
  names: string[];
  onSaved: () => void;
}) {
  const [text, setText] = useState(names.join(", "));
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setError(null);
    setGenericSignatures(text)
      .then((kept) => {
        setText(kept.join(", "));
        onSaved();
        playUi("success");
      })
      .catch((e) => {
        setError(String(e));
        playUi("error");
      });
  };
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="program names, e.g. aider, goose"
        aria-label="Program names to watch, separated by commas"
        className="min-w-0 flex-1 font-mono text-xs"
      />
      <Button variant="outline" size="sm"
        type="submit"
      >
        Save
      </Button>
      <span className="w-full text-xs text-muted-foreground">
        A running program with one of these names shows as an agent (presence
        only, inferred).
      </span>
      {error && (
        <Alert variant="destructive" className="w-full text-sm wrap-anywhere">
          {error}
        </Alert>
      )}
    </form>
  );
}
