"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ActionState } from "../_lib/actions";
import { useNotebookSync } from "./sync";
import {
  estimate,
  safeReturn,
  withFrom,
  notebook,
  placeKey,
  priceLabel,
  type Entry,
  type HistoryEvent,
  type Place,
} from "../_lib/model";

type Submit = (state: ActionState, data: FormData) => Promise<ActionState>;

export function AddButton() {
  const path = usePathname();
  const params = useSearchParams();
  if (path === notebook + "/new") return null;
  const place =
    path === notebook && !params.get("q") ? params.get("place") : null;
  const from = safeReturn(path + "?" + params);
  return (
    <Link
      href={withFrom(notebook + "/new", from, place ? { place } : undefined)}
      className="md-plus"
      aria-label="Add Product"
    >
      +
    </Link>
  );
}

export function GlobalSearch() {
  const q = useSearchParams().get("q") ?? "";
  return <SearchInput key={q} query={q} />;
}

function SearchInput({ query }: { query: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState(query);
  const { saved } = useNotebookSync();
  const index = useMemo(
    () =>
      saved?.entries.map((entry) => ({
        entry,
        text: [entry.display_name, entry.unit_label, ...entry.aliases]
          .join(" ")
          .normalize()
          .toLowerCase(),
      })) ?? [],
    [saved],
  );
  const terms = draft.trim().normalize().toLowerCase().split(/\s+/);
  const suggestions = [];
  if (draft.trim().length >= 2 && draft !== query) {
    for (const row of index) {
      if (terms.every((term) => row.text.includes(term))) suggestions.push(row);
      if (suggestions.length === 5) break;
    }
  }
  return (
    <form
      action={notebook}
      role="search"
      className="md-search"
      onSubmit={(event) => {
        if (event.defaultPrevented) return;
        event.preventDefault();
        const q = draft.trim();
        router.push(notebook + (q ? "?" + new URLSearchParams({ q }) : ""));
      }}
    >
      <input
        aria-label="Search all products"
        type="search"
        name="q"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        maxLength={120}
        placeholder="Search all products"
        autoComplete="off"
      />
      <button type="submit">Search</button>
      {suggestions.length > 0 && (
        <div className="md-local-suggestions" aria-label="Local matches">
          {suggestions.map(({ entry }) => (
            <Link
              key={entry.id}
              href={notebook + "/" + entry.id}
              prefetch={false}
            >
              {entry.display_name ?? "Name needs review"} ·{" "}
              {entry.unit_label ?? "Unit unknown"}
            </Link>
          ))}
        </div>
      )}
    </form>
  );
}

// Store only a tab-local scroll offset indexed by a one-way fingerprint of the list URL.
function scrollKey(path: string) {
  let hash = 2166136261;
  for (const character of path)
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619);
  return "mydiary-scroll:" + (hash >>> 0).toString(36);
}

export function ListLink({
  href,
  from,
  children,
  className,
  label,
}: {
  href: string;
  from: string;
  children: ReactNode;
  className: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      className={className}
      aria-label={label}
      prefetch={false}
      onClick={(event) => {
        if (
          event.button ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        try {
          sessionStorage.setItem(scrollKey(from), String(window.scrollY));
        } catch {
          /* browsing still works */
        }
      }}
    >
      {children}
    </Link>
  );
}

export function RestoreList({ from, saved }: { from: string; saved: boolean }) {
  useEffect(() => {
    if (
      !saved &&
      new URLSearchParams(window.location.search).get("resume") !== "1"
    )
      return;
    let frame = 0;
    try {
      const key = scrollKey(from);
      const offset = sessionStorage.getItem(key);
      if (offset !== null) {
        sessionStorage.removeItem(key);
        frame = requestAnimationFrame(() => window.scrollTo(0, Number(offset)));
      }
    } catch {
      /* browsing still works */
    }
    return () => cancelAnimationFrame(frame);
  }, [from, saved]);
  return null;
}

function returnWithScroll(from: string) {
  return from + (from.includes("?") ? "&" : "?") + "resume=1";
}

export function GuardedForm({
  action,
  from,
  children,
  label = "Save",
  confirm,
  inline = false,
}: {
  action: Submit;
  from: string;
  children?: ReactNode;
  label?: string;
  confirm?: string;
  inline?: boolean;
}) {
  const router = useRouter();
  const [state, submit, pending] = useActionState(action, {});
  const [dirty, setDirty] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const permitExit = useRef(false);
  const prompt = "Leave without saving your changes?";

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (permitExit.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    const leave = (event: Event) => {
      const target = event.target;
      if (permitExit.current || !(target instanceof Element)) return;
      const leaving =
        event instanceof SubmitEvent
          ? target !== form.current
          : event instanceof MouseEvent &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.shiftKey &&
            !event.altKey &&
            Boolean(target.closest("a[href]"));
      if (!leaving) return;
      if (window.confirm(prompt)) {
        permitExit.current = true;
        // Reset the bypass if the destination fails or is the current route.
        window.setTimeout(() => {
          permitExit.current = false;
        }, 2000);
      } else {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", leave, true);
    document.addEventListener("submit", leave, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", leave, true);
      document.removeEventListener("submit", leave, true);
    };
  }, [dirty]);

  return (
    <form
      ref={form}
      action={submit}
      className={inline ? "md-remove" : "md-form"}
      onChange={() => setDirty(true)}
      onSubmit={(event) => {
        if (!navigator.onLine || (confirm && !window.confirm(confirm)))
          event.preventDefault();
      }}
    >
      {children}
      {state.error && (
        <p role="alert" className="md-error">
          {state.error}
        </p>
      )}
      <OnlineNotice />
      <div className="md-actions">
        <button
          type="submit"
          disabled={pending}
          className={inline ? "md-outline md-danger" : "md-primary"}
        >
          {pending ? "Saving…" : label}
        </button>
        {!inline && (
          <button
            type="button"
            className="md-outline"
            disabled={pending}
            onClick={() => {
              if (dirty && !window.confirm(prompt)) return;
              permitExit.current = true;
              router.replace(returnWithScroll(from), { scroll: false });
            }}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function OnlineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const check = () => setOffline(!navigator.onLine);
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  return offline ? (
    <p role="alert" className="md-error">
      Connect to the internet before saving.
    </p>
  ) : null;
}

function RateFields({
  mrpEnabled,
  initialAmount = "",
  initialMrp = "",
  initialDiscount = "",
  initialMode = "discount",
  optional,
  focus,
}: {
  mrpEnabled: boolean;
  initialAmount?: string;
  initialMrp?: string;
  initialDiscount?: string;
  initialMode?: "direct" | "discount";
  optional?: boolean;
  focus?: boolean;
}) {
  const [mode, setMode] = useState(initialMode);
  const [amount, setAmount] = useState(initialAmount);
  const [mrp, setMrp] = useState(initialMrp);
  const [discount, setDiscount] = useState(initialDiscount);
  const activeMode = mrpEnabled ? mode : "direct";
  const mrpInput = useRef<HTMLInputElement>(null);
  const rateInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focus) return;
    const input =
      activeMode === "discount" && !mrpInput.current?.value
        ? mrpInput.current
        : rateInput.current;
    input?.focus({ preventScroll: true });
    input?.select();
  }, [activeMode, focus]);
  const calculated = activeMode === "discount" ? estimate(mrp, discount) : null;
  return (
    <>
      {mrpEnabled && (
        <>
          <input type="hidden" name="mode" value={activeMode} />
          <label>
            MRP{" "}
            <input
              ref={mrpInput}
              name="mrp"
              inputMode="decimal"
              maxLength={14}
              value={mrp}
              onChange={(event) => setMrp(event.target.value)}
              required={!optional && activeMode === "discount"}
              placeholder="₹"
            />
          </label>
        </>
      )}
      {activeMode === "direct" ? (
        <label>
          <span className="md-label-line">
            {optional ? "Purchase Rate" : "New purchase rate"}
            {optional && <span className="md-optional">optional</span>}
          </span>
          <input
            ref={rateInput}
            name="amount"
            inputMode="decimal"
            maxLength={14}
            required={!optional}
            placeholder="₹"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            onFocus={focus ? (event) => event.target.select() : undefined}
          />
        </label>
      ) : (
        <>
          <label>
            Discount (%){" "}
            <input
              ref={rateInput}
              name="discount"
              inputMode="decimal"
              maxLength={8}
              required={!optional}
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </label>
          <output aria-live="polite" className="md-estimate">
            Calculated rate <strong>{calculated ?? "—"}</strong>
          </output>
        </>
      )}
      {mrpEnabled && (
        <button
          type="button"
          className="md-text-link md-rate-method"
          onClick={() =>
            setMode(activeMode === "direct" ? "discount" : "direct")
          }
        >
          {activeMode === "direct"
            ? "Use MRP and discount"
            : "Enter a direct rate"}
        </button>
      )}
    </>
  );
}

function DateField({ initial, today }: { initial: string; today: string }) {
  const [date, setDate] = useState(initial);
  return (
    <label>
      Purchase date{" "}
      <input
        type="date"
        name="date"
        value={date}
        max={today}
        required
        onChange={(event) => setDate(event.target.value)}
      />
    </label>
  );
}

export function ProductForm({
  action,
  entry,
  places,
  selected,
  other,
  units,
  from,
}: {
  action: Submit;
  entry?: Entry;
  places: Place[];
  selected: string;
  other: string[];
  units: string[];
  from: string;
}) {
  const [name, setName] = useState(entry?.display_name ?? "");
  const [unit, setUnit] = useState(entry?.unit_label ?? "");
  const [primary, setPrimary] = useState(selected);
  const [showFolder, setShowFolder] = useState(false);
  const [additional, setAdditional] = useState(other);
  const [confirmedRakesh, setConfirmedRakesh] = useState(false);
  const selectedPlaces = places.filter((p) =>
    [primary, ...additional].includes(placeKey(p)),
  );
  const confirmRakesh =
    selectedPlaces.some(
      (p) => p.isRakesh && ![selected, ...other].includes(placeKey(p)),
    ) ||
    (!entry && selectedPlaces.some((p) => p.isRakesh));
  return (
    <GuardedForm action={action} from={from}>
      <label>
        Product Name{" "}
        <input
          name="name"
          required
          maxLength={250}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label>
        Unit{" "}
        <input
          name="unit"
          list="mydiary-units"
          required
          maxLength={120}
          placeholder="e.g. kg or 50 kg bag"
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
        />
      </label>
      <datalist id="mydiary-units">
        {units.map((value) => (
          <option value={value} key={value} />
        ))}
      </datalist>
      {!entry && (
        <div className="md-folder-choice">
          <span>
            {places.find((place) => placeKey(place) === primary)?.label ??
              "Choose a folder"}
          </span>
          <button
            type="button"
            className="md-inline-method"
            aria-expanded={showFolder}
            onClick={() => setShowFolder((value) => !value)}
          >
            {primary ? "Change" : "Choose"}
          </button>
        </div>
      )}
      {entry || showFolder ? (
        <label>
          Category or Subcategory
          <select
            name="place"
            required
            value={primary}
            onChange={(event) => {
              const next = event.target.value;
              setPrimary(next);
              setAdditional((values) =>
                values.filter((value) => value !== next),
              );
              if (!entry && next) setShowFolder(false);
            }}
          >
            <option value="">Choose a category</option>
            {places.map((place) => (
              <option key={placeKey(place)} value={placeKey(place)}>
                {place.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="place" value={primary} />
      )}
      {!entry && (
        <RateFields
          mrpEnabled={selectedPlaces.some((p) => p.root === "mrp")}
          optional
        />
      )}
      {entry && (
        <details className="md-disclosure">
          <summary>
            Additional categories
            {additional.length ? " (" + additional.length + ")" : ""}
          </summary>
          <div className="md-options">
            {places
              .filter((place) => placeKey(place) !== primary)
              .map((place) => {
                const key = placeKey(place);
                return (
                  <label key={key} className="md-check">
                    <input
                      type="checkbox"
                      name="otherPlace"
                      value={key}
                      checked={additional.includes(key)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setAdditional((values) =>
                          checked
                            ? [...values, key]
                            : values.filter((value) => value !== key),
                        );
                      }}
                    />
                    {place.label}
                  </label>
                );
              })}
          </div>
        </details>
      )}
      {confirmRakesh && (
        <label className="md-check">
          <input
            type="checkbox"
            name="confirmRakesh"
            required
            checked={confirmedRakesh}
            onChange={(event) => setConfirmedRakesh(event.target.checked)}
          />
          This is a confirmed Rakesh Masala product
        </label>
      )}
    </GuardedForm>
  );
}

export function PurchaseForm({
  entry,
  action,
  today,
  from,
  correction,
}: {
  entry: Entry;
  action: Submit;
  today?: string;
  from: string;
  correction?: HistoryEvent;
}) {
  const [reason, setReason] = useState("");
  const [newer, setNewer] = useState(false);
  const current =
    entry.amount === null
      ? ""
      : priceLabel(entry.amount).replace(/[₹,\s]/g, "");
  return (
    <GuardedForm action={action} from={from}>
      <RateFields
        mrpEnabled={entry.mrp_enabled}
        focus
        initialAmount={
          correction
            ? (correction.directAmount ?? correction.amount ?? "")
            : current
        }
        initialMrp={String(
          (correction ? correction.mrp : entry.remembered_mrp) ?? "",
        )}
        initialMode={correction?.mode ?? "discount"}
        initialDiscount={correction?.discount ?? ""}
      />
      {correction && today && (
        <DateField initial={correction.purchaseDate ?? ""} today={today} />
      )}
      {entry.amount !== null && !entry.purchase_date && !correction && (
        <label className="md-check">
          <input
            type="checkbox"
            name="newer"
            checked={newer}
            onChange={(event) => setNewer(event.target.checked)}
          />
          This purchase is newer than the saved rate with an unknown date
        </label>
      )}
      {correction && (
        <label>
          Reason for correction{" "}
          <input
            name="reason"
            required
            maxLength={250}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
    </GuardedForm>
  );
}
