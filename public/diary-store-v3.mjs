import { olderSnapshot, validNotebook } from "./mydiary-data.mjs";

const database = "rajan-private-diary";
const signalKey = "rajan-diary-event";
const blockKey = "rajan-diary-login-state";
const lifetime = 72 * 60 * 60 * 1000;
const requestTimeout = 18_000;
const storageTimeout = 2000;
const unavailable = Symbol("offline storage unavailable");
let connection;
const inFlight = new Map();
const nonce = () => crypto.getRandomValues(new Uint32Array(4)).join("-");

function open() {
  if (connection) return connection;
  const opening = new Promise((resolve, reject) => {
    let cleared = false;
    let abandoned = false;
    const request = indexedDB.open(database, 2);
    const fail = (error) => {
      if (abandoned) return;
      abandoned = true;
      clearTimeout(timer);
      reject(error);
    };
    const timer = setTimeout(
      () => fail(new Error("Offline storage did not open")),
      storageTimeout,
    );
    request.onblocked = () =>
      fail(new Error("Offline storage is open in another tab"));
    request.onupgradeneeded = ({ oldVersion }) => {
      if (abandoned) {
        request.transaction.abort();
        return;
      }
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
      const db = request.result;
      if (abandoned) {
        db.close();
        return;
      }
      clearTimeout(timer);
      const disconnect = () => {
        db.close();
        if (connection === opening) connection = undefined;
      };
      db.onversionchange = disconnect;
      db.onclose = disconnect;
      resolve(db);
      if (cleared) emit();
    };
    request.onerror = () => fail(request.error);
  });
  connection = opening;
  void opening.catch(() => {
    if (connection === opening) connection = undefined;
  });
  return opening;
}

// The metadata and snapshot commit in one transaction. Different tabs share it.
async function access(mode, operation, stateKey = "state") {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("diary", mode);
    const store = tx.objectStore("diary");
    const read = store.get(stateKey);
    let result;
    const timer = setTimeout(() => {
      try {
        tx.abort();
      } catch {
        /* A completed transaction cannot be aborted. */
      }
      reject(new Error("Offline storage transaction did not finish"));
    }, storageTimeout);
    const fail = (error) => {
      clearTimeout(timer);
      reject(error);
    };
    read.onsuccess = () => {
      try {
        result = operation(store, read.result ?? { epoch: 0 });
      } catch (error) {
        tx.abort();
        fail(error);
      }
    };
    tx.oncomplete = () => {
      clearTimeout(timer);
      resolve(result?.result ?? result);
    };
    tx.onabort = () => fail(tx.error ?? new Error("Diary transaction aborted"));
    tx.onerror = () => fail(tx.error);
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
  const cleared = await access("readwrite", (store, state) => {
    if (
      (state.block === "login" || marker() === "login") &&
      marker() !== "logout"
    ) {
      store.put({ epoch: state.epoch }, "state");
      store.put({ epoch: 0 }, "state-v2");
      return true;
    }
    return false;
  });
  if (cleared && marker() === "login") mark(null);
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

async function persistSnapshot(version, data, ticket) {
  const v2 = version === 2;
  const stateKey = v2 ? "state-v2" : "state";
  return access(
    "readwrite",
    (store, state) => {
      if (state.block || marker()) return "blocked";
      if (ticket && state.lease?.id !== ticket) return "busy";
      const different = state.scope && state.scope !== data.scope;
      if (different && !ticket) return "blocked";
      if (!different) {
        if (
          !v2 &&
          ((state.counts?.products && !data.counts.products) ||
            (state.counts?.rates && !data.counts.rates))
        )
          return "failed";
        if (
          state.generatedAt &&
          olderSnapshot(data.generatedAt, state.generatedAt)
        )
          return state.validUntil > Date.now() ? "current" : "failed";
      }
      const savedAt = Date.now();
      const validUntil = savedAt + lifetime;
      store.put(
        { ...data, savedAt, validUntil },
        v2 ? "snapshot-v2" : "snapshot",
      );
      store.put(
        {
          epoch: state.epoch + (different ? 1 : 0),
          scope: data.scope,
          counts: data.counts,
          generatedAt: data.generatedAt,
          validUntil,
          ...(state.lease && { lease: state.lease }),
        },
        stateKey,
      );
      return "saved";
    },
    stateKey,
  );
}

export async function saveNotebook(data) {
  if (!validNotebook(data)) return "failed";
  const result = await persistSnapshot(2, data);
  if (result === "saved") emit();
  return result;
}

async function refresh({ version, scope, onSnapshot }) {
  if (!navigator.onLine || marker()) return "offline";
  const v2 = version === 2;
  const stateKey = v2 ? "state-v2" : "state";
  const ticket = await access(
    "readwrite",
    (store, state) => {
      if (state.block) return "blocked";
      if (state.lease?.until > Date.now()) return null;
      const lease = {
        id: nonce(),
        until: Date.now() + requestTimeout + 2 * storageTimeout,
      };
      store.put({ ...state, lease }, stateKey);
      return lease.id;
    },
    stateKey,
  ).catch(() => unavailable);
  if (ticket === "blocked" || marker()) return "blocked";
  if (!ticket) return "busy";
  // Only the authenticated, account-scoped notebook can show a session copy
  // when IndexedDB is unavailable. The public shell still uses saved storage.
  if (ticket === unavailable && !(v2 && scope && onSnapshot)) return "failed";
  let changed = false;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeout);
  try {
    const response = await fetch(
      v2 ? "/api/mydiary/snapshot" : "/api/diary-snapshot",
      {
        cache: "no-store",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      },
    );
    if ([401, 403].includes(response.status)) {
      // The hosting login can reject the request before myDiary sees it.
      if (v2 && response.headers.get("X-MyDiary-Snapshot") !== "2")
        return "hosting-login";
      if (ticket !== unavailable) {
        const cleared = await access(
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
        ).catch(() => unavailable);
        if (cleared !== unavailable) {
          changed = cleared;
          return cleared ? "denied" : "busy";
        }
      }
      if (marker()) return "blocked";
      mark("denied");
      changed = true;
      return "denied";
    }
    if (!response.ok) return "failed";
    const data = await response.json();
    if (!(v2 ? validNotebook(data) : validSnapshot(data))) return "failed";
    if (scope && data.scope !== scope) return "denied";
    const result =
      ticket === unavailable
        ? unavailable
        : await persistSnapshot(version, data, ticket).catch(() => unavailable);
    if (result === unavailable) {
      if (!(v2 && scope && onSnapshot) || marker()) return "failed";
      onSnapshot(data);
      return "session";
    }
    changed = result === "saved";
    return result;
  } catch {
    return "failed";
  } finally {
    clearTimeout(timeout);
    if (ticket !== unavailable)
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

export function syncDiary({
  afterEdit = false,
  version = 1,
  scope,
  onSnapshot,
} = {}) {
  const options = { version, scope, onSnapshot };
  const existing = inFlight.get(version);
  if (existing) {
    if (afterEdit && !existing.next)
      existing.next = existing.job.then((result) =>
        result === "denied" || result === "blocked"
          ? result
          : syncDiary({ ...options, afterEdit: true }),
      );
    return existing.next ?? existing.job;
  }
  const job = (async () => {
    const until = Date.now() + requestTimeout + 5000;
    try {
      let result = await refresh(options);
      while (afterEdit && result === "busy" && Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        result = await refresh(options);
      }
      return result;
    } catch {
      return "failed";
    }
  })().finally(() => inFlight.delete(version));
  inFlight.set(version, { job });
  return job;
}

export async function diaryBlock() {
  return (
    marker() ??
    (await access("readonly", (_store, state) => state.block ?? null))
  );
}
