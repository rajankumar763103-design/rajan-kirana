"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import type { FormEvent } from "react";
import type { Language } from "../_catalogue/types";
import { markDiaryEdited } from "../_offline/bridge";
import { importCsv } from "./actions";
import type { ImportState } from "./actions";

const labels = {
  en: {
    file: "CSV file",
    preview: "Preview CSV",
    apply: "Import new records",
    working: "Checking CSV…",
    products: "products",
    variants: "variants",
    added: "Imported",
    sample: "First 12 products",
    row: "CSV row",
    blocked: "Resolve these issues and preview the file again.",
    ready: "This preview is ready. Confirm to add new records.",
    limit: "Select a CSV with at most 2,000 rows and 750 KB.",
    header: "Use the exact columns in the downloaded template.",
    empty: "The CSV contains no data rows.",
    syntax: "The CSV has malformed quotes.",
    columns: "This row has the wrong number of columns.",
    name: "Enter at least one product name.",
    productGroup: "Rows for this product disagree.",
    duplicate: "A product or variant is repeated.",
    variant: "Enter a variant key, or leave all variant fields blank.",
    pair: "Sizes, quantities and verified MRPs need their corresponding units.",
    rate: "Check the rate mode and its required fields.",
    total: "The calculated rate differs from the inputs.",
    value: "Check the value in this column.",
    category: "Choose an active category code.",
    unit: "Choose active unit codes.",
    existing:
      "A matching product already exists, including archived products. Use the product editor for corrections.",
    changed: "The file changed. Preview it again.",
    failed:
      "The database rejected this file or was unavailable. No records were imported.",
    encoding: "Save the file as CSV UTF-8.",
  },
  hi: {
    file: "CSV फ़ाइल",
    preview: "पहले जाँचें",
    apply: "नया सामान जोड़ें",
    working: "CSV जाँच जारी है…",
    products: "सामान",
    variants: "पैक",
    added: "जोड़ दिया",
    sample: "पहले 12 सामान",
    row: "CSV पंक्ति",
    blocked: "इन गलतियों को ठीक करके फिर जाँचें।",
    ready: "जाँच पूरी है। नया सामान जोड़ने के लिए पुष्टि करें।",
    limit: "CSV में अधिकतम 2,000 पंक्तियाँ और 750 KB हों।",
    header: "डाउनलोड किए हुए टेम्पलेट के वही कॉलम रखें।",
    empty: "CSV में सामान की कोई पंक्ति नहीं है।",
    syntax: "CSV में उद्धरण चिह्न गलत हैं।",
    columns: "इस पंक्ति के कॉलम गलत हैं।",
    name: "कम से कम एक नाम भरें।",
    productGroup: "इस सामान की पंक्तियों में जानकारी अलग है।",
    duplicate: "सामान या पैक दो बार है।",
    variant: "पैक का कोड भरें या पैक की पूरी जानकारी खाली छोड़ें।",
    pair: "माप, मात्रा और दर्ज MRP के साथ उनकी इकाई भी भरें।",
    rate: "भाव का तरीका और उसकी जानकारी जाँचें।",
    total: "हिसाब वाला भाव भरी जानकारी से अलग है।",
    value: "इस कॉलम की जानकारी जाँचें।",
    category: "चालू श्रेणी का कोड चुनें।",
    unit: "चालू इकाई का कोड चुनें।",
    existing: "यह सामान पहले से है। बदलाव के लिए उसका पेज खोलें।",
    changed: "फ़ाइल बदल गई। फिर से जाँचें।",
    failed: "फ़ाइल मंजूर नहीं हुई या सर्वर नहीं मिला। कोई सामान नहीं जोड़ा गया।",
    encoding: "फ़ाइल को CSV UTF-8 में सेव करें।",
  },
};

export function BackupForm({ language }: { language: Language }) {
  const t = labels[language];
  const [state, dispatch, pending] = useActionState(
    async (previous: ImportState, data: FormData) => {
      try {
        return await importCsv(previous, data);
      } catch {
        return {
          stage: "error",
          problems: [{ code: "failed" }],
        } as ImportState;
      }
    },
    {},
  );
  const [, startTransition] = useTransition();
  const [newFile, setNewFile] = useState(true);
  const shown = newFile ? {} : state;
  useEffect(() => {
    if (state.stage === "applied") markDiaryEdited();
  }, [state]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget);
    data.set("operation", button?.getAttribute("value") ?? "preview");
    data.set("digest", shown.digest ?? "");
    setNewFile(false);
    startTransition(() => dispatch(data));
  }
  return (
    <form onSubmit={submit} className="register-form">
      <fieldset disabled={pending}>
        <label>
          {t.file}
          <input
            type="file"
            name="file"
            required
            accept=".csv,text/csv"
            onChange={() => setNewFile(true)}
          />
        </label>
        <div className="home-actions">
          <button className="secondary-button" value="preview" type="submit">
            {t.preview}
          </button>
          {shown.digest && (
            <button className="primary-button" value="apply" type="submit">
              {t.apply}
            </button>
          )}
        </div>
      </fieldset>
      <div role="status" className="auth-message">
        {pending
          ? t.working
          : shown.stage === "applied"
            ? `${t.added} · ${shown.products} ${t.products} · ${shown.variants} ${t.variants}`
            : shown.problems?.length
              ? t.blocked
              : shown.digest
                ? t.ready
                : ""}
      </div>
      {!!shown.problems?.length && (
        <ul className="section">
          {shown.problems.map((issue, index) => (
            <li key={index}>
              {issue.row && `${t.row} ${issue.row} · `}
              {issue.column && `${issue.column} · `}
              {t[issue.code as keyof typeof t] ?? t.failed}
            </li>
          ))}
        </ul>
      )}
      {!!shown.sample?.length && (
        <section className="section">
          <h2>{t.sample}</h2>
          <p>
            {shown.products} {t.products} · {shown.variants} {t.variants}
          </p>
          <ul className="product-list">
            {shown.sample.map((item) => (
              <li className="product-row" key={item.name}>
                {item.name} · {item.category} · {item.variants} {t.variants}
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}
