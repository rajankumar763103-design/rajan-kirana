"use client";

import Link from "next/link";
import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import type { FormEvent, ReactNode } from "react";
import { displayName, suggestName } from "./names";
import { dictionary, kindClass, packingDetails, priceLabel } from "./register";
import type { PriceSlot, SaveState, saveRegisterForm } from "./register-action";
import type { Category, Language, Product, Sale, Unit, Variant } from "./types";

export function PriceForm({
  action,
  language,
  children,
  returnToProduct = false,
  onSaved,
  canSave = true,
  moveOnEnter = false,
}: {
  action: (
    state: SaveState,
    data: FormData,
  ) => ReturnType<typeof saveRegisterForm>;
  language: Language;
  children: ReactNode;
  returnToProduct?: boolean;
  onSaved?: () => void;
  canSave?: boolean;
  moveOnEnter?: boolean;
}) {
  const text = dictionary[language];
  const ref = useRef<HTMLFormElement>(null);
  const dirty = useRef(false);
  const [state, dispatch, waiting] = useActionState(action, { status: "idle" });
  const [, startTransition] = useTransition();
  useEffect(() => {
    function guard(event: Event) {
      if (!dirty.current) return;
      if (event.type === "beforeunload") {
        event.preventDefault();
        (event as BeforeUnloadEvent).returnValue = "";
      } else {
        const target = event.target instanceof Element ? event.target : null;
        const link =
          event.type === "click" ? target?.closest("a[href]") : undefined;
        const mouse = event instanceof MouseEvent ? event : null;
        const navigate =
          link &&
          !link.getAttribute("href")?.startsWith("#") &&
          !link.hasAttribute("target") &&
          !mouse?.ctrlKey &&
          !mouse?.metaKey &&
          !mouse?.shiftKey &&
          !mouse?.altKey;
        if (
          (navigate ||
            (event.type === "submit" && event.target !== ref.current)) &&
          !window.confirm(text.unsaved)
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
    }
    window.addEventListener("beforeunload", guard);
    document.addEventListener("click", guard, true);
    document.addEventListener("submit", guard, true);
    return () => {
      window.removeEventListener("beforeunload", guard);
      document.removeEventListener("click", guard, true);
      document.removeEventListener("submit", guard, true);
    };
  }, [text.unsaved]);

  useEffect(() => {
    if (state.status !== "saved") return;
    dirty.current = false;
    onSaved?.();
    if (returnToProduct && state.slug)
      window.location.assign(`/product/${state.slug}`);
  }, [state, returnToProduct, onSaved]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    startTransition(() => dispatch(values));
  }
  const feedback = {
    idle: "",
    saved: text.saved,
    invalid: text.saveInvalid,
    conflict: text.saveConflict,
    duplicatePack: text.duplicatePack,
    error: text.saveError,
  }[state.status];
  return (
    <form
      ref={ref}
      className="register-form"
      onSubmit={submit}
      onKeyDown={
        moveOnEnter
          ? (event) => {
              if (
                event.key !== "Enter" ||
                event.nativeEvent.isComposing ||
                !(event.target instanceof HTMLInputElement) ||
                event.target.inputMode !== "decimal"
              )
                return;
              event.preventDefault();
              const inputs = Array.from(
                event.currentTarget.querySelectorAll(
                  'input[inputmode="decimal"]',
                ),
              );
              const next =
                inputs[inputs.indexOf(event.target) + 1] ??
                event.currentTarget.querySelector('button[type="submit"]');
              if (next instanceof HTMLElement) next.focus();
            }
          : undefined
      }
      onChange={() => {
        dirty.current = true;
      }}
    >
      <fieldset className="register-fields" disabled={waiting}>
        {children}
      </fieldset>
      <div className="save-bar">
        {(canSave || waiting) && (
          <button className="primary-button" disabled={waiting} type="submit">
            {waiting ? text.pendingSave : text.save}
          </button>
        )}
        <p
          role="status"
          className={
            state.status === "saved" ? "saved-feedback" : "form-feedback"
          }
        >
          {waiting ? "" : feedback}
        </p>
        {state.status === "conflict" && !waiting && (
          <button
            className="small-action"
            type="button"
            onClick={() => window.location.reload()}
          >
            {text.refresh}
          </button>
        )}
      </div>
    </form>
  );
}

function UnitSelect({
  name,
  label,
  units,
  initial,
  onChange,
}: {
  name: string;
  label: string;
  units: Unit[];
  initial?: string | null;
  onChange?: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        name={name}
        defaultValue={initial ?? ""}
        onChange={
          onChange ? (event) => onChange(event.target.value) : undefined
        }
      >
        <option value="">—</option>
        {units.map(({ id, name }) => (
          <option key={id} value={id}>
            {name.en}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AmountInput({
  name,
  amount,
  label,
}: {
  name: string;
  amount?: number | null;
  label: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        inputMode="decimal"
        autoComplete="off"
        maxLength={13}
        defaultValue={amount ?? ""}
        pattern="[0-9]+([.][0-9]{1,2})?"
      />
    </label>
  );
}

function QuantityInput({
  name,
  quantity,
  label,
}: {
  name: string;
  quantity?: number | null;
  label: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        inputMode="decimal"
        maxLength={19}
        pattern="[0-9]+([.][0-9]{1,6})?"
        defaultValue={quantity ?? ""}
      />
    </label>
  );
}

function PriceFields({
  slot,
  sale,
  variant,
  language,
  units,
  baseId,
  packingId,
}: {
  slot: PriceSlot;
  sale?: Sale;
  variant?: Variant;
  language: Language;
  units: Unit[];
  baseId?: string;
  packingId?: string;
}) {
  const t = dictionary[language];
  const wholesale = slot.kind === "wholesale_price";
  const packing = sale && variant ? packingDetails(sale, variant) : undefined;
  return (
    <div className="price-form-grid">
      <AmountInput
        name={`${slot.key}.amount`}
        amount={sale?.price?.[slot.kind]}
        label={t.priceAmount}
      />
      <UnitSelect
        key={sale ? "existing" : wholesale ? packingId : baseId}
        name={`${slot.key}.unit`}
        label={wholesale ? t.packingType : t.saleUnit}
        units={units}
        initial={sale?.unit_id ?? (wholesale ? packingId : baseId)}
      />
      {wholesale && (
        <>
          <input
            type="hidden"
            name={`${slot.key}.shownQty`}
            value={packing?.quantity ?? ""}
          />
          <input
            type="hidden"
            name={`${slot.key}.shownQtyUnit`}
            value={packing?.unit?.id ?? ""}
          />
          <QuantityInput
            name={`${slot.key}.qty`}
            label={t.packingQty}
            quantity={packing?.quantity}
          />
          <UnitSelect
            name={`${slot.key}.qtyUnit`}
            label={t.packingQtyUnit}
            units={units}
            initial={packing?.unit?.id ?? variant?.base_unit_id ?? baseId}
          />
        </>
      )}
    </div>
  );
}

export function ProductEditor({
  action,
  language,
  product,
  variant,
  categories,
  units,
  slots,
  canPrice,
  addVariant,
  defaultCategory,
}: {
  action: Parameters<typeof PriceForm>[0]["action"];
  language: Language;
  product?: Product;
  variant?: Variant;
  categories: Category[];
  units: Unit[];
  slots: PriceSlot[];
  canPrice: boolean;
  addVariant: boolean;
  defaultCategory?: string;
}) {
  const text = dictionary[language];
  const [category, setCategory] = useState(
    product?.category_id ?? defaultCategory ?? categories[0]?.id,
  );
  const [baseChoice, setBaseChoice] = useState("");
  const [extra, setExtra] = useState(0);
  const selectUnit = (code: string) =>
    units.find((unit) => unit.code === code)?.id;
  const ration = categories.find(({ id }) => id === category)?.slug === "rasan";
  const baseId =
    variant?.base_unit_id ??
    (baseChoice || selectUnit(ration ? "kg" : "packet") || units[0]?.id);
  const packingId = selectUnit(ration ? "bori" : "peti");
  const mainName =
    (language === "en" ? product?.name_en : product?.name_hi) ??
    product?.name_en ??
    product?.name_hi ??
    "";
  const [name, setName] = useState(mainName);
  const alternate = useRef<HTMLInputElement>(null);
  const alt = language === "en" ? product?.name_hi : product?.name_en;
  const suggestion = suggestName(name, language === "en" ? "hi" : "en");
  const save = useCallback(() => setExtra(0), []);
  const fixed = slots.filter((slot) => slot.kind !== "wholesale_price");
  const wholesale = slots.filter((slot) => slot.kind === "wholesale_price");

  return (
    <PriceForm
      action={action}
      language={language}
      returnToProduct={!product || addVariant}
      onSaved={save}
    >
      {!addVariant && (
        <>
          <div className="basic-fields">
            <label>
              {text.productName}
              <input
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={250}
              />
            </label>
            <label>
              {text.category}
              <select
                name="category"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setBaseChoice("");
                }}
                required
              >
                {categories.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name[language]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <details className="optional-fields">
            <summary>{text.alternateName}</summary>
            <label className="sr-only" htmlFor="alternate-name">
              {text.alternateName}
            </label>
            <input
              id="alternate-name"
              ref={alternate}
              name="alternate"
              maxLength={250}
              defaultValue={alt ?? ""}
            />
            {suggestion && suggestion !== alt && (
              <button
                className="small-action"
                type="button"
                onClick={() => {
                  if (alternate.current) {
                    const setter = Object.getOwnPropertyDescriptor(
                      HTMLInputElement.prototype,
                      "value",
                    )?.set;
                    setter?.call(alternate.current, suggestion);
                    alternate.current.dispatchEvent(
                      new Event("input", { bubbles: true }),
                    );
                  }
                }}
              >
                {text.useSuggestion} ·{" "}
                {displayName(suggestion, language === "en" ? "hi" : "en")}
              </button>
            )}
          </details>
        </>
      )}
      {(addVariant || product) && (
        <label>
          {text.variantName}
          <input
            name="variantLabel"
            maxLength={250}
            defaultValue={
              (language === "en" ? variant?.label_en : variant?.label_hi) ?? ""
            }
          />
        </label>
      )}
      <div className="basic-fields">
        <QuantityInput
          name="size"
          quantity={variant?.size_value}
          label={text.packSize}
        />
        <UnitSelect
          name="sizeUnit"
          label={text.sizeUnit}
          initial={variant?.size_unit_id}
          units={units}
        />
      </div>
      {!variant && (
        <UnitSelect
          key={category}
          name="baseUnit"
          label={text.defaultUnit}
          units={units}
          initial={baseId}
          onChange={setBaseChoice}
        />
      )}
      {canPrice && (
        <div className="edit-prices">
          {fixed.map((slot) => {
            const sale = variant?.sales.find(
              (option) => option.id === slot.sale?.id,
            );
            const field = (
              <PriceFields
                slot={slot}
                sale={sale}
                variant={variant}
                language={language}
                units={units}
                baseId={baseId}
                packingId={packingId}
              />
            );
            if (sale)
              return (
                <section
                  className={`price-card ${kindClass[slot.kind]}`}
                  key={slot.key}
                >
                  <h2>{priceLabel(slot.kind, language)}</h2>
                  {field}
                </section>
              );
            return (
              <details
                className={`price-card ${kindClass[slot.kind]}`}
                key={slot.key}
              >
                <summary>
                  {slot.kind === "mrp" ? text.addMrp : text.addRetail}
                </summary>
                {field}
              </details>
            );
          })}
          {(wholesale.length > 0 || extra > 0) && (
            <section className="price-card wholesale">
              <h2>{text.wholesale}</h2>
              {wholesale.map((slot) => (
                <PriceFields
                  slot={slot}
                  key={slot.key}
                  sale={variant?.sales.find(
                    (option) => option.id === slot.sale?.id,
                  )}
                  variant={variant}
                  language={language}
                  units={units}
                  baseId={baseId}
                  packingId={packingId}
                />
              ))}
              {Array.from({ length: extra }, (_, index) => (
                <PriceFields
                  key={index}
                  slot={{ key: `pack${index}`, kind: "wholesale_price" }}
                  variant={variant}
                  language={language}
                  units={units}
                  baseId={baseId}
                  packingId={packingId}
                />
              ))}
            </section>
          )}
          {extra < 10 && (
            <button
              className="small-action wholesale"
              type="button"
              onClick={() => setExtra(extra + 1)}
            >
              ＋ {text.addWholesale}
            </button>
          )}
        </div>
      )}
    </PriceForm>
  );
}

export function PriceProductLink({
  slug,
  language,
}: {
  slug: string;
  language: Language;
}) {
  return (
    <Link className="back-link" href={`/product/${slug}`}>
      ← {dictionary[language].viewProduct}
    </Link>
  );
}
