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
import { entryName, estimate, priceLabel, type Entry } from "../_lib/model";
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
      <NotebookSync scope={scope} preserveDrafts={dirty}>
        {children}
      </NotebookSync>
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
    if (busy || !navigator.onLine) return;
    setFeedback("");
    setBusy(true);
    try {
      const result = await saveRates(Object.values(drafts));
      if (result.error) setFeedback(result.error);
      else {
        clear();
        setFeedback("Changes saved.");
        router.refresh();
        sync.run();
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

function RateEditor({ entry }: { entry: Entry }) {
  const { drafts, update, busy } = useContext(Rates);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const name = entryName(entry);
  const unit = entry.unit_label ?? "unit unknown";
  const label = priceLabel(entry.amount);
  const initialAmount =
    entry.amount === null ? "" : label.replace(/[₹,\s]/g, "");
  const initialMrp = String(entry.remembered_mrp ?? "");
  const mode = entry.mrp_enabled ? "discount" : "direct";
  const [activeMode, setActiveMode] = useState<RateDraft["mode"]>(mode);
  const draft = drafts[entry.id];
  const values = draft ?? {
    mode: activeMode,
    amount: initialAmount,
    mrp: initialMrp,
    discount: "",
    newer: false,
  };
  function change(next: Partial<typeof values>) {
    const changed = { ...values, ...next };
    const amountChanged = changed.amount.trim() !== initialAmount;
    const dirty =
      changed.newer ||
      changed.mrp !== initialMrp ||
      (changed.mode === "discount" ? changed.discount !== "" : amountChanged);
    update(
      entry.id,
      dirty
        ? {
            ...changed,
            id: entry.id,
            revision: draft?.revision ?? entry.revision,
            mrpEnabled: entry.mrp_enabled,
            request: crypto.randomUUID(),
          }
        : undefined,
    );
  }
  if (!open && !draft)
    return (
      <button
        type="button"
        className="md-rate"
        aria-label={
          (entry.amount === null ? "Add rate for " : "Edit rate for ") +
          name +
          ", " +
          unit +
          (entry.amount === null ? "" : ", " + label)
        }
        onClick={() => {
          flushSync(() => setOpen(true));
          input.current?.focus();
          input.current?.select();
        }}
      >
        {label}
      </button>
    );
  if (!entry.unit_label) return <small>Set the unit in Product Details.</small>;
  const discount = values.mode === "discount";
  return (
    <fieldset className="md-inline-rate" disabled={busy}>
      {entry.mrp_enabled && (!initialMrp || discount) && (
        <label>
          MRP
          <input
            ref={!initialMrp && discount ? input : undefined}
            inputMode="decimal"
            maxLength={14}
            value={values.mrp}
            onChange={(event) => change({ mrp: event.target.value })}
          />
        </label>
      )}
      <label>
        {discount ? "Discount (%)" : "Purchase rate"}
        <input
          ref={initialMrp || !discount ? input : undefined}
          inputMode="decimal"
          maxLength={discount ? 8 : 14}
          aria-label={
            (discount ? "Discount for " : "Purchase rate for ") +
            name +
            ", " +
            unit
          }
          value={discount ? values.discount : values.amount}
          onChange={(event) =>
            change(
              discount
                ? { discount: event.target.value }
                : { amount: event.target.value },
            )
          }
        />
      </label>
      {discount && (
        <output>Rate {estimate(values.mrp, values.discount) ?? "—"}</output>
      )}
      {entry.mrp_enabled && (
        <button
          type="button"
          className="md-inline-method"
          onClick={() => {
            const next = discount ? "direct" : "discount";
            flushSync(() => {
              setActiveMode(next);
              change({ mode: next });
            });
            input.current?.focus();
            input.current?.select();
          }}
        >
          {discount ? "Direct rate" : "Use discount"}
        </button>
      )}
      {entry.amount !== null && !entry.purchase_date && (
        <label className="md-inline-legacy">
          <input
            type="checkbox"
            checked={values.newer}
            onChange={(event) => change({ newer: event.target.checked })}
          />
          Newer than undated rate
        </label>
      )}
    </fieldset>
  );
}
