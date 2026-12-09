import { olderSnapshot, validNotebook } from "./mydiary-data.mjs";

const database = "rajan-private-diary";
const signalKey = "rajan-diary-event";
const blockKey = "rajan-diary-login-state";
const lifetime = 72 * 60 * 60 * 1000;
const requestTimeout = 18_000;
let connection;
const inFlight = new Map();
const nonce = () => crypto.getRandomValues(new Uint32Array(4)).join("-");

function open() {
  return (connection ??= new Promise((resolve, reject) => {
    let cleared = false;
    const request = indexedDB.open(database, 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (!oldVersion) {
        request.result.createObjectStore("diary");
        return;
      }
      // Discard snapshots taken before the catalogue reset, while keeping sign-out and access blocks.
      const store = request.transaction.objectStore("diary");
      for (const [stateKey, snapshotKey] of [
        ["state", "snapshot"],
        ["state-v2", "snapshot-v2"],
      ]) {
        store.delete(snapshotKey);
        const previous = store.get(stateKey);
        previous.onsuccess = () => {
          const { epoch = 0, block } = previous.result ?? {};
          store.put(
            { epoch: epoch + 1, ...(block ? { block } : {}) },
            stateKey,
          );
        };
      }
      cleared = true;
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        connection = undefined;
      };
      resolve(request.result);
      if (cleared) emit();
    };
    request.onerror = () => {
      connection = undefined;
      reject(request.error);
    };
  }));
}

// The metadata and snapshot commit in one transaction. Different tabs share it.
async function access(mode, operation, stateKey = "state") {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("diary", mode);
    const store = tx.objectStore("diary");
    const read = store.get(stateKey);
    let result;
    read.onsuccess = () => {
      try {
        result = operation(store, read.result ?? { epoch: 0 });
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(result?.result ?? result);
    tx.onabort = () =>
      reject(tx.error ?? new Error("Diary transaction aborted"));
    tx.onerror = () => reject(tx.error);
  });
}

function marker() {
  try {
    return localStorage.getItem(blockKey);
  } catch {
    return null;
  }
}
function mark(value) {
  try {
    if (value) localStorage.setItem(blockKey, value);
    else localStorage.removeItem(blockKey);
  } catch {
    /* IndexedDB also stores the block. */
  }
}

function emit() {
  window.dispatchEvent(new Event(signalKey));
  try {
    localStorage.setItem(signalKey, nonce());
  } catch {
    /* Single-tab events still work. */
  }
}

export function onDiaryChange(listener) {
  const changed = (event) => {
    if (event.key === signalKey || event.key === blockKey || event.key === null)
      listener();
  };
  window.addEventListener(signalKey, listener);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(signalKey, listener);
    window.removeEventListener("storage", changed);
  };
}

export async function clearDiary(block = "logout") {
  mark(block);
  emit();
  await access("readwrite", (store, state) => {
    store.delete("snapshot");
    store.delete("snapshot-v2");
    store.put({ epoch: 0, block }, "state-v2");
    store.put({ epoch: state.epoch + 1, block }, "state");
  });
  emit();
}

export async function finishLogin() {
  await access("readwrite", (store, state) => {
    if (
      (state.block === "login" || marker() === "login") &&
      marker() !== "logout"
    ) {
      store.put({ epoch: state.epoch }, "state");
      store.put({ epoch: 0 }, "state-v2");
      if (marker() === "login") mark(null);
    }
  });
}

export async function sendLogout() {
  const reason =
    marker() ??
    (await access("readonly", (_store, state) => state.block ?? null));
  if (reason !== "logout") return true;
  const response = await fetch("/api/diary-session", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(requestTimeout),
  });
  return response.ok;
}

export async function savedDiary(version = 1) {
  if (marker()) return null;
  const saved = await access(
    "readonly",
    (store, state) =>
      !state.block && state.validUntil > Date.now()
        ? store.get(version === 2 ? "snapshot-v2" : "snapshot")
        : null,
    version === 2 ? "state-v2" : "state",
  );
  return marker() || !saved?.validUntil || saved.validUntil <= Date.now()
    ? null
    : saved;
}

const finite = (value) =>
  value === null || (typeof value === "number" && Number.isFinite(value));
const optionalText = (value) => value === null || typeof value === "string";
const record = (value) => value && typeof value === "object";
const slug = (value) =>
  typeof value === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
const instant = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const keys = (array, field) => new Set(array.map((row) => row[field]));

export function validSnapshot(data) {
  if (
    !record(data) ||
    data.version !== 1 ||
    !instant(data.generatedAt) ||
    !/^[a-f0-9]{64}$/.test(data.scope ?? "") ||
    !["en", "hi"].includes(data.language) ||
    !record(data.counts)
  )
    return false;
  for (const key of ["categories", "products", "rates"]) {
    if (
      !Array.isArray(data[key]) ||
      data[key].length !== data.counts[key] ||
      !data[key].every(record)
    )
      return false;
  }
  const { categories, products, rates } = data;
  if (
    !categories.length ||
    !categories.every(
      (c) =>
        typeof c.id === "string" &&
        slug(c.slug) &&
        typeof c.name_en === "string" &&
        typeof c.name_hi === "string",
    ) ||
    keys(categories, "id").size !== categories.length ||
    keys(categories, "slug").size !== categories.length
  )
    return false;
  const ids = keys(categories, "id");
  if (
    !products.every(
      (p) =>
        typeof p.id === "string" &&
        ids.has(p.category_id) &&
        slug(p.slug) &&
        (p.name_en || p.name_hi) &&
        ["name_en", "name_hi", "brand_en", "brand_hi"].every((k) =>
          optionalText(p[k]),
        ) &&
        Array.isArray(p.aliases) &&
        p.aliases.every((a) => typeof a === "string"),
    ) ||
    keys(products, "id").size !== products.length ||
    keys(products, "slug").size !== products.length
  )
    return false;
  const slugs = keys(products, "slug");
  return (
    keys(rates, "variant_id").size === rates.length &&
    rates.every(
      (r) =>
        typeof r.variant_id === "string" &&
        slugs.has(r.product_slug) &&
        [null, "direct", "discount"].includes(r.mode) &&
        [
          "amount",
          "quantity",
          "size_value",
          "unit_cost",
          "litre_cost",
          "discount",
          "mrp",
        ].every((k) => finite(r[k])) &&
        [
          "label_en",
          "label_hi",
          "size_unit",
          "unit",
          "packing",
          "mahajan",
        ].every((k) => optionalText(r[k])) &&
        (r.updated_at === null || instant(r.updated_at)) &&
        (r.previous === null ||
          (record(r.previous) &&
            typeof r.previous.amount === "number" &&
            finite(r.previous.amount) &&
            finite(r.previous.quantity) &&
            instant(r.previous.date) &&
            optionalText(r.previous.unit) &&
            optionalText(r.previous.packing))),
    )
  );
}

async function refresh(version) {
  if (!navigator.onLine || marker()) return "offline";
  const v2 = version === 2;
  const stateKey = v2 ? "state-v2" : "state";
  const snapshotKey = v2 ? "snapshot-v2" : "snapshot";
  const ticket = await access(
    "readwrite",
    (store, state) => {
      if (state.block || state.lease?.until > Date.now()) return null;
      const lease = {
        id: nonce(),
        until: Date.now() + requestTimeout + 4000,
      };
      store.put({ ...state, lease }, stateKey);
      return lease.id;
    },
    stateKey,
  );
  if (!ticket) return "busy";
  let changed = false;
  try {
    const response = await fetch(
      v2 ? "/api/mydiary/snapshot" : "/api/diary-snapshot",
      {
        cache: "no-store",
        signal: AbortSignal.timeout(requestTimeout),
        headers: { Accept: "application/json" },
      },
    );
    if ([401, 403].includes(response.status)) {
      // The hosting login can reject the request before myDiary sees it.
      if (v2 && response.headers.get("X-MyDiary-Snapshot") !== "2")
        return "hosting-login";
      changed = await access(
        "readwrite",
        (store, state) => {
          if (state.lease?.id !== ticket || marker()) return false;
          store.delete("snapshot");
          store.delete("snapshot-v2");
          store.put({ epoch: 0, block: "denied" }, "state");
          store.put({ epoch: 0, block: "denied" }, "state-v2");
          return true;
        },
        stateKey,
      );
      return changed ? "denied" : "busy";
    }
    if (!response.ok) return "failed";
    const data = await response.json();
    if (!(v2 ? validNotebook(data) : validSnapshot(data))) return "failed";
    const result = await access(
      "readwrite",
      (store, state) => {
        if (state.lease?.id !== ticket || state.block || marker())
          return "busy";
        const different = state.scope && state.scope !== data.scope;
        // A different validated account never inherits the preceding account’s data.
        if (
          !different &&
          ((!v2 && state.counts?.products && !data.counts.products) ||
            (!v2 && state.counts?.rates && !data.counts.rates) ||
            (state.generatedAt &&
              olderSnapshot(data.generatedAt, state.generatedAt)))
        )
          return "failed";
        const savedAt = Date.now(),
          validUntil = savedAt + lifetime;
        store.put({ ...data, savedAt, validUntil }, snapshotKey);
        store.put(
          {
            epoch: state.epoch + (different ? 1 : 0),
            scope: data.scope,
            counts: data.counts,
            generatedAt: data.generatedAt,
            validUntil,
          },
          stateKey,
        );
        return "saved";
      },
      stateKey,
    );
    changed = result === "saved";
    return result;
  } catch {
    return "failed";
  } finally {
    await access(
      "readwrite",
      (store, state) => {
        if (state.lease?.id === ticket) {
          const { lease, ...rest } = state;
          void lease;
          store.put(rest, stateKey);
        }
      },
      stateKey,
    ).catch(() => {});
    if (changed) emit();
  }
}

export function syncDiary({ afterEdit = false, version = 1 } = {}) {
  const existing = inFlight.get(version);
  if (existing) {
    if (afterEdit) existing.queued = true;
    return existing.job;
  }
  const state = { queued: false };
  state.job = (async () => {
    let result;
    do {
      const urgent = afterEdit || state.queued;
      state.queued = false;
      const until = Date.now() + requestTimeout + 5000;
      do {
        try {
          result = await refresh(version);
        } catch {
          result = "failed";
        }
        if (result !== "busy" || !urgent || Date.now() >= until) break;
        await new Promise((resolve) => setTimeout(resolve, 450));
      } while (Date.now() < until);
    } while (state.queued);
    return result;
  })().finally(() => {
    inFlight.delete(version);
  });
  inFlight.set(version, state);
  return state.job;
}

export async function diaryBlock() {
  return (
    marker() ??
    (await access("readonly", (_store, state) => state.block ?? null))
  );
}
