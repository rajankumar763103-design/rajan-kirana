"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { importNotebookCsv, type CsvState } from "./actions";
import { useNotebookSync } from "../_components/sync";

const messages: Record<string, string> = {
  header: "Use the columns from the v2 template or an existing v1 file.",
  version: "Use format version 2 in every row.",
  empty: "The file contains no entries.",
  limit: "Choose a file up to 750 KB with no more than 2,000 data rows.",
  encoding: "Save the file as CSV UTF-8.",
  columns: "This row has the wrong number of columns.",
  syntax: "Check the quotes in your CSV.",
  value: "Check the value in this field.",
  date: "Use a valid calendar date or leave an unknown date blank.",
  category:
    "Check the category or folder key and any Rakesh Masala confirmation.",
  unit: "Check the active legacy unit codes.",
  duplicate: "This file repeats a key.",
  existing:
    "A key already belongs to an existing or archived record. Use Product Details for changes.",
  changed: "The file or catalogue folders changed. Preview again.",
  readOnly: "The catalogue is read-only right now.",
  rate: "Check the pricing fields and the purchase date.",
  total: "The exact current rate does not match the rate inputs.",
  pair: "Size and size unit must be entered together.",
  legacyBasis:
    "This legacy row needs review of the purchase quantity, packing, MRP unit or supplier field before conversion.",
  failed:
    "Couldn’t confirm the import. Preview the file again to check which keys exist.",
};

export function NotebookCsvForm() {
  const { run } = useNotebookSync();
  const [state, submit, pending] = useActionState(
    async (previous: CsvState, form: FormData) => {
      try {
        return await importNotebookCsv(previous, form);
      } catch {
        return { problems: [{ code: "failed" }] };
      }
    },
    {},
  );
  const [changed, setChanged] = useState(true);
  const [, startTransition] = useTransition();
  const synced = useRef<CsvState | null>(null);
  const shown = changed ? {} : state;
  useEffect(() => {
    if (state.applied && synced.current !== state) {
      synced.current = state;
      run();
    }
  }, [state, run]);

  return (
    <form
      method="post"
      className="md-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || !navigator.onLine) return;
        const button = (event.nativeEvent as SubmitEvent).submitter;
        const form = new FormData(event.currentTarget);
        form.set(
          "operation",
          changed ? "preview" : (button?.getAttribute("value") ?? "preview"),
        );
        setChanged(false);
        startTransition(() => submit(form));
      }}
    >
      <label>
        CSV file
        <input
          type="file"
          name="file"
          required
          accept=".csv,text/csv"
          disabled={pending}
          onChange={() => setChanged(true)}
        />
      </label>
      <div className="md-actions">
        <button
          className="md-outline"
          type="submit"
          name="operation"
          value="preview"
          disabled={pending}
        >
          Preview CSV
        </button>
        {shown.token && (
          <button
            className="md-primary"
            type="submit"
            name="operation"
            value="apply"
            disabled={pending || !shown.token}
          >
            Import new entries
          </button>
        )}
      </div>
      <p role="status">
        {pending
          ? "Checking CSV…"
          : shown.applied
            ? "Imported " + shown.applied + " entries."
            : shown.token
              ? shown.count + " entries ready to import."
              : ""}
      </p>
      {!!shown.problems?.length && (
        <ul role="alert" className="md-error">
          {shown.problems.map((problem, index) => (
            <li key={index}>
              {problem.row && "Row " + problem.row + " · "}
              {problem.column && problem.column + " · "}
              {messages[problem.code] ?? messages.failed}
            </li>
          ))}
        </ul>
      )}
      {!!shown.similar && (
        <p>
          {shown.similar} rows share a name and unit. They will remain separate
          entries.
        </p>
      )}
      {shown.legacy && (
        <p>
          This legacy file will create independent entries. Purchase dates will
          stay unknown.
        </p>
      )}
      {!!shown.sample?.length && (
        <div>
          <h2>Preview</h2>
          <ul className="md-history">
            {shown.sample.map((item, index) => (
              <li key={index}>
                <div>
                  <strong>{item.name ?? "Name needs review"}</strong> ·{" "}
                  {item.unit ?? "Unit unknown"}
                  <small>{item.placements.join(" · ")}</small>
                </div>
                <div>
                  {item.amount === null ? "Rate unknown" : "₹" + item.amount}
                  <small>{item.date ?? "Date unknown"}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
