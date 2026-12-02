"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { markDiaryEdited } from "../_offline/bridge";
import type { FormEvent, ReactNode } from "react";
import { displayName, suggestName } from "./names";
import { dictionary, formatMoney, purchaseBasis } from "./register";
import type { SaveState, saveRegisterForm } from "./register-action";
import type {
  BrandDefault,
  Category,
  Language,
  Product,
  PurchaseRow,
  Unit,
  Variant,
} from "./types";

export function PriceForm({
  action,
  language,
  children,
  returnToProduct = false,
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
  canSave?: boolean;
  moveOnEnter?: boolean;
}) {
  const text = dictionary[language];
  const ref = useRef<HTMLFormElement>(null);
  const dirty = useRef(false);
  const [state, dispatch, waiting] = useActionState(
    async (previous: SaveState, data: FormData): Promise<SaveState> => {
      try {
        return await action(previous, data);
      } catch {
        return { status: "error" };
      }
    },
    { status: "idle" },
  );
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
    markDiaryEdited();
    if (returnToProduct && state.slug)
      window.location.assign(`/product/${state.slug}?saved=1`);
  }, [state, returnToProduct]);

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
  previousName,
  onChange,
}: {
  name: string;
  label: string;
  units: Unit[];
  initial?: string | null;
  previousName?: string | null;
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
        {initial && previousName && !units.some(({ id }) => id === initial) && (
          <option value={initial}>{previousName}</option>
        )}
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
  places = 2,
}: {
  name: string;
  amount?: number | null;
  label: string;
  places?: number;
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
        pattern={`[0-9]+([.][0-9]{1,${places}})?`}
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

export function ProductEditor({
  action,
  language,
  product,
  variant,
  categories,
  units,
  rate,
  defaults,
  addVariant,
  defaultCategory,
}: {
  action: Parameters<typeof PriceForm>[0]["action"];
  language: Language;
  product?: Product;
  variant?: Variant;
  categories: Category[];
  units: Unit[];
  rate?: PurchaseRow;
  defaults: BrandDefault[];
  addVariant: boolean;
  defaultCategory?: string;
}) {
  const text = dictionary[language];
  const [category, setCategory] = useState(
    product?.category_id ?? defaultCategory ?? categories[0]?.id,
  );
  const [baseChoice, setBaseChoice] = useState("");
  const selectUnit = (code: string) =>
    units.find((unit) => unit.code === code)?.id;
  const ration = categories.find(({ id }) => id === category)?.slug === "rasan";
  const baseId =
    variant?.base_unit_id ??
    (baseChoice || selectUnit(ration ? "kg" : "packet") || units[0]?.id);
  const mainName =
    (language === "en" ? product?.name_en : product?.name_hi) ??
    product?.name_en ??
    product?.name_hi ??
    "";
  const [name, setName] = useState(mainName);
  const alternate = useRef<HTMLInputElement>(null);
  const alt = language === "en" ? product?.name_hi : product?.name_en;
  const suggestion = suggestName(name, language === "en" ? "hi" : "en");
  const [brand, setBrand] = useState(
    product?.brand_en ?? product?.brand_hi ?? "",
  );
  const brands =
    brand === (product?.brand_en ?? product?.brand_hi)
      ? [brand, product?.brand_hi]
      : [brand];
  const brandDiscount = defaults.find((entry) =>
    brands.some(
      (value) =>
        value?.trim().normalize("NFC").toLowerCase() === entry.brand_key,
    ),
  )?.discount;

  return (
    <PriceForm action={action} language={language} returnToProduct>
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
      {!addVariant && (
        <label>
          {text.brand}
          <input
            name="brand"
            maxLength={120}
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
          />
        </label>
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
          previousName={variant?.sizeUnit?.name.en}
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
      <PurchaseFields
        rate={rate}
        units={units}
        language={language}
        defaultDiscount={brandDiscount}
        defaultMode={
          categories.find((entry) => entry.id === category)?.purchaseMode
        }
      />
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

export function PurchaseFields({
  rate,
  units,
  language,
  defaultDiscount,
  compact = false,
  defaultMode = "direct",
}: {
  rate?: PurchaseRow;
  units: Unit[];
  language: Language;
  defaultDiscount?: number | null;
  compact?: boolean;
  defaultMode?: "direct" | "discount";
}) {
  const t = dictionary[language];
  const [modeChoice, setMode] = useState<"direct" | "discount" | null>(null);
  const mode = modeChoice ?? rate?.mode ?? defaultMode;
  const [directAmount, setDirectAmount] = useState(
    rate?.direct_amount?.toString() ?? "",
  );
  const [mrp, setMrp] = useState(rate?.mrp?.toString() ?? "");
  const [enteredDiscount, setDiscount] = useState<string | null>(
    rate?.discount?.toString() ?? null,
  );
  const discount =
    enteredDiscount ??
    rate?.discount?.toString() ??
    (!rate?.mode ? (defaultDiscount?.toString() ?? "") : "");
  const calculated =
    mrp.trim() &&
    discount.trim() &&
    Number(mrp) >= 0 &&
    Number(discount) >= 0 &&
    Number(discount) <= 100
      ? (Number(mrp) * (100 - Number(discount))) / 100
      : null;
  const packing = (
    <>
      <QuantityInput
        name="quantity"
        quantity={rate?.quantity}
        label={t.quantityReceived}
      />
      <UnitSelect
        name="quantityUnit"
        label={t.quantityUnit}
        units={units}
        initial={rate?.quantity_unit_id}
        previousName={rate?.unit}
      />
      <UnitSelect
        name="packing"
        label={t.purchasePacking}
        units={units}
        initial={rate?.packing_id}
        previousName={rate?.packing}
      />
    </>
  );

  return (
    <section className="price-card purchase edit-prices">
      <label>
        {t.mode}
        <select
          name="mode"
          value={mode}
          onChange={(event) =>
            setMode(event.target.value === "discount" ? "discount" : "direct")
          }
        >
          <option value="direct">{t.direct}</option>
          <option value="discount">{t.discountMode}</option>
        </select>
      </label>
      {mode === "direct" ? (
        <label>
          {t.directAmount}
          <input
            name="purchaseAmount"
            inputMode="decimal"
            pattern="[0-9]+([.][0-9]{1,2})?"
            value={directAmount}
            onChange={(event) => setDirectAmount(event.target.value)}
          />
        </label>
      ) : (
        <>
          <div className="price-form-grid">
            <label>
              {t.purchaseMrp}
              <input
                name="purchaseMrp"
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]{1,2})?"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
              />
            </label>
            <label>
              {t.discount}
              <input
                name="discount"
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]{1,4})?"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </label>
          </div>
          <p className="muted">{t.rateHelp}</p>
          {!mrp && rate?.verified_mrp != null && (
            <button
              type="button"
              className="small-action"
              onClick={() => setMrp(String(rate.verified_mrp))}
            >
              {t.verifiedMrp} · {formatMoney(rate.verified_mrp)}
              {rate.verified_mrp_unit && ` / ${rate.verified_mrp_unit}`}
            </button>
          )}
          {calculated !== null && Number.isFinite(calculated) && (
            <output className="purchase-preview">
              {t.purchaseRate} <strong>{formatMoney(calculated)}</strong>
            </output>
          )}
        </>
      )}
      {compact && rate?.mode ? (
        <details>
          <summary>
            {t.editPacking}
            {purchaseBasis(rate) && ` · ${purchaseBasis(rate)}`}
          </summary>
          <div className="price-form-grid">{packing}</div>
        </details>
      ) : (
        <div className="price-form-grid">{packing}</div>
      )}
      <label>
        {t.mahajan}
        <input
          name="mahajan"
          maxLength={150}
          defaultValue={rate?.mahajan ?? ""}
        />
      </label>
    </section>
  );
}
