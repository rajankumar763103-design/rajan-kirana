"use client";

import { unstable_rethrow } from "next/navigation";
import { useNotebookSync } from "./sync";
import { useActionState, useState } from "react";
import { removeFolders, removeProducts, saveCategory } from "../_lib/admin";

export function CategoryForm({
  root,
  id,
  revision,
  name,
  order,
  label,
}: {
  root: string;
  id: string | null;
  revision: number | null;
  name?: string;
  order: number;
  label: string;
}) {
  const { beginEdit, complete } = useNotebookSync();
  const [draftName, setDraftName] = useState(name ?? "");
  const [draftOrder, setDraftOrder] = useState(String(order));
  const [state, action, pending] = useActionState(
    async (previous: { error?: string; saved?: boolean }, data: FormData) => {
      try {
        const result = await saveCategory(
          { root, id, revision },
          previous,
          data,
        );
        if (result.saved) {
          if (revision === null) {
            setDraftName("");
            setDraftOrder(String(order + 1));
          }
          await complete();
        }
        return result;
      } catch (error) {
        unstable_rethrow(error);
        return {
          error:
            "Couldn’t confirm the save. Your changes are still here. Try again.",
        };
      }
    },
    {},
  );
  return (
    <form
      action={action}
      className="md-category-form"
      onChange={beginEdit}
      onSubmit={(event) => {
        if (!beginEdit()) event.preventDefault();
      }}
    >
      <label>
        {label}
        <input
          name="name"
          value={draftName}
          onChange={(event) => setDraftName(event.target.value)}
          placeholder="Subcategory name"
          required
          maxLength={160}
        />
      </label>
      <label>
        Order
        <input
          name="order"
          value={draftOrder}
          onChange={(event) => setDraftOrder(event.target.value)}
          type="number"
          min={0}
          max={999999}
          required
        />
      </label>
      <button className="md-outline" disabled={pending}>
        {revision === null ? "Add" : "Save"}
      </button>
      {state.saved && !pending && (
        <p className="md-notice" role="status">
          Category saved.
        </p>
      )}
      {state.error && (
        <p className="md-error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function ArchiveSelection({
  items,
  kind,
}: {
  items: Array<{ id: string; name: string; unit?: string; revision?: number }>;
  kind: "folders" | "products";
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [state, action, pending] = useActionState(
    kind === "folders" ? removeFolders : removeProducts,
    {},
  );
  const [dismissed, setDismissed] = useState<typeof state.preview>();
  const preview =
    state.preview && dismissed !== state.preview ? state.preview : null;
  const noun = kind === "folders" ? "subcategories" : "products";

  return (
    <form className="md-selection" action={action}>
      <ul className="md-history">
        {items.map((item) => (
          <li key={item.id}>
            <label className="md-check">
              <input
                type="checkbox"
                name="selected"
                value={item.id}
                checked={selected.includes(item.id)}
                disabled={Boolean(preview)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelected((previous) =>
                    checked
                      ? [...previous, item.id]
                      : previous.filter((id) => id !== item.id),
                  );
                }}
              />
              <span>
                <strong>{item.name}</strong>
                {item.unit && <small>{item.unit}</small>}
              </span>
            </label>
            {item.revision !== undefined && (
              <input
                type="hidden"
                name="revision"
                value={item.id + ":" + item.revision}
              />
            )}
          </li>
        ))}
      </ul>
      {state.error && (
        <p className="md-error" role="alert">
          {state.error}
        </p>
      )}
      {preview ? (
        <div className="md-confirm" role="group" aria-label="Confirm removal">
          <strong>
            Remove {preview.ids.length} {noun}?
          </strong>
          <p>
            {kind === "folders"
              ? `${preview.count} active products affected. Products and their history stay in the parent categories.`
              : "The selected products will leave the active list. Their purchase history will be kept."}
          </p>
          <button
            className="md-outline"
            name="confirm"
            value="1"
            disabled={pending}
          >
            Confirm Removal
          </button>{" "}
          <button
            className="md-outline"
            type="button"
            onClick={() => setDismissed(preview)}
          >
            Cancel
          </button>
        </div>
      ) : (
        <button className="md-outline" disabled={!selected.length || pending}>
          Review Removal ({selected.length})
        </button>
      )}
    </form>
  );
}
