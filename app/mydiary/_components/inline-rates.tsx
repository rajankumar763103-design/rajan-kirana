"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { saveRates, type RateDraft } from "../_lib/actions";
import {
  discountFor,
  entryName,
  estimatedInput,
  priceLabel,
  type Entry,
} from "../_lib/model";
import { NotebookSync, useNotebookSync } from "./sync";

const Rates = createContext<{
  drafts: Record<string, RateDraft>;
  update: (id: string, value?: RateDraft) => void;
  clear: () => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  epoch: number;
}>({
  drafts: {},
  update() {},
  clear() {},
  busy: false,
  setBusy() {},
  epoch: 0,
});

export function NotebookRates({
  scope,
  children,
}: {
  scope: string;
  children: ReactNode;
}) {
  const [drafts, setDrafts] = useState<Record<string, RateDraft>>({});
  const [busy, setBusy] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const dirty = Object.keys(drafts).length > 0;
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  return (
    <Rates.Provider
      value={{
        drafts,
        update(id, value) {
          setDrafts((previous) => {
            if (value) return { ...previous, [id]: value };
            const next = { ...previous };
            delete next[id];
            return next;
          });
        },
        clear() {
          setDrafts({});
          setEpoch((old) => old + 1);
        },
        busy,
        setBusy,
        epoch,
      }}
    >
      <NotebookSync scope={scope}>{children}</NotebookSync>
    </Rates.Provider>
  );
}

export function RateChanges() {
  const { drafts, clear, busy, setBusy } = useContext(Rates);
  const sync = useNotebookSync();
  const router = useRouter();
  const [feedback, setFeedback] = useState("");
  const count = Object.keys(drafts).length;
  async function submit() {
    if (busy) return;
    if (!sync.beginEdit()) {
      setFeedback("Connect to the internet before saving.");
      return;
    }
    setFeedback("");
    setBusy(true);
    try {
      const result = await saveRates(Object.values(drafts));
      if (result.error) setFeedback(result.error);
      else {
        clear();
        setFeedback("Changes saved.");
        router.refresh();
        if (!(await sync.complete()))
          setFeedback(
            "Changes saved. Sync Data in Settings to refresh the offline copy.",
          );
      }
    } catch {
      setFeedback(
        "Couldn’t confirm the save. Your changes are still here. Try saving again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!count && feedback && (
        <p className="md-width md-notice md-rate-message" role="status">
          {feedback}
        </p>
      )}
      {count > 0 && (
        <div className="md-batch">
          {feedback && <p role="alert">{feedback}</p>}
          <div>
            <button
              className="md-primary"
              disabled={busy}
              onClick={() => void submit()}
            >
              {busy ? "Saving…" : "Save Changes (" + count + ")"}
            </button>
            <button
              className="md-outline"
              disabled={busy}
              onClick={() => {
                clear();
                setFeedback("");
                router.refresh();
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function InlineRate({ entry }: { entry: Entry }) {
  const { epoch } = useContext(Rates);
  return <RateEditor key={epoch + "/" + entry.revision} entry={entry} />;
}

function sameNumber(value: string, initial: string) {
  const text = value.trim();
  return (
    text === initial ||
    (Boolean(initial) &&
      /^\d+(?:\.\d*)?$|^\.\d+$/.test(text) &&
      Number(text) === Number(initial))
  );
}

function RateEditor({ entry }: { entry: Entry }) {
  const { drafts, update, busy } = useContext(Rates);
  const sync = useNotebookSync();
  const [open, setOpen] = useState<"amount" | "mrp" | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const name = entryName(entry);
  const unit = entry.unit_label ?? "unit unknown";
  const label = priceLabel(entry.amount);
  const initialAmount =
    entry.amount === null ? "" : label.replace(/[₹,\s]/g, "");
  const initialMrp = entry.mrp_enabled
    ? String(entry.remembered_mrp ?? "")
    : "";
  const initialDiscount = entry.mrp_enabled
    ? String(entry.remembered_discount ?? "")
    : "";
  const draft = drafts[entry.id];
  const values = draft ?? {
    mode: entry.mrp_enabled ? ("direct-prices" as const) : ("direct" as const),
    amount: initialAmount,
    mrp: initialMrp,
    discount: initialDiscount,
    newer: false,
  };

  function change(next: typeof values) {
    const dirty =
      !sameNumber(next.amount, initialAmount) ||
      !sameNumber(next.mrp, initialMrp) ||
      !sameNumber(next.discount, initialDiscount);
    update(
      entry.id,
      dirty
        ? {
            ...next,
            id: entry.id,
            revision: draft?.revision ?? entry.revision,
            request: crypto.randomUUID(),
          }
        : undefined,
    );
  }

  function changePrice(field: "amount" | "mrp", value: string) {
    if (!entry.mrp_enabled) {
      change({ ...values, amount: value });
      return;
    }
    if (field === "amount") {
      change({
        ...values,
        mode: value.trim() ? "direct-prices" : "clear",
        amount: value,
        discount:
          value.trim() && values.mrp.trim() && !sameNumber(value, values.amount)
            ? discountFor(values.mrp, value)
            : values.discount,
      });
      return;
    }

    const rate = estimatedInput(value, values.discount);
    const mrpChanged = !sameNumber(value, initialMrp);
    if (rate !== null && mrpChanged) {
      change({ ...values, mode: "discount", mrp: value, amount: rate });
    } else {
      const amount = values.mode === "discount" ? initialAmount : values.amount;
      change({
        ...values,
        mode: sameNumber(amount, initialAmount)
          ? "prices"
          : amount.trim()
            ? "direct-prices"
            : "clear",
        mrp: value,
        amount,
      });
    }
  }

  function editBox(field: "amount" | "mrp") {
    const mrp = field === "mrp";
    const fieldName = mrp ? "MRP" : "Purchase rate";
    const value = values[field];
    const aria = fieldName + " for " + name + ", " + unit;
    if (open === field)
      return (
        <label className="md-edit-price">
          {entry.mrp_enabled && <span>{fieldName}</span>}
          <input
            ref={input}
            aria-label={aria}
            inputMode="decimal"
            maxLength={14}
            value={value}
            onChange={(event) => changePrice(field, event.target.value)}
          />
        </label>
      );

    // Invalid input remains visible for correction rather than being formatted as money.
    const displayed = value.trim()
      ? /^\d*\.?\d+$/.test(value.trim())
        ? priceLabel(value.trim())
        : value
      : entry.mrp_enabled
        ? "—"
        : "Add Rate";
    return (
      <button
        type="button"
        className="md-rate"
        aria-label={
          mrp
            ? "Edit " + aria + ", " + displayed
            : (value.trim() ? "Edit rate for " : "Add rate for ") +
              name +
              ", " +
              unit +
              (value.trim() ? ", " + displayed : "")
        }
        onClick={() => {
          if (entry.mrp_enabled && entry.remembered_discount === undefined) {
            sync.run();
            return;
          }
          sync.beginEdit();
          flushSync(() => setOpen(field));
          input.current?.focus();
          input.current?.select();
        }}
      >
        {entry.mrp_enabled && <span>{fieldName}</span>}
        <strong>{displayed}</strong>
      </button>
    );
  }

  return (
    <fieldset className="md-inline-rate" disabled={busy}>
      {entry.mrp_enabled ? (
        <div className="md-price-pair">
          {editBox("amount")}
          {editBox("mrp")}
        </div>
      ) : (
        editBox("amount")
      )}
      {draft &&
        entry.amount !== null &&
        !entry.purchase_date &&
        draft.amount.trim() &&
        draft.mode !== "prices" && (
          <label className="md-inline-legacy">
            <input
              type="checkbox"
              checked={values.newer}
              onChange={(event) =>
                change({ ...values, newer: event.target.checked })
              }
            />
            Newer than undated rate
          </label>
        )}
    </fieldset>
  );
}
