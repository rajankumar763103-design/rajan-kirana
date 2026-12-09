import {
  clearDiary,
  diaryBlock,
  finishLogin,
  onDiaryChange,
  savedDiary,
  sendLogout,
  syncDiary,
} from "./diary-store-v2.mjs";
import {
  makeIndex,
  packingText,
  productName,
  searchIndex,
} from "./diary-search.mjs";

const words = {
  en: {
    home: "Home",
    all: "Products",
    rates: "Rates",
    settings: "Settings",
    title: "Purchase register",
    categories: "Categories",
    search: "Search name, brand or local spelling",
    add: "Add product",
    update: "Update rates",
    edit: "Edit product",
    editRate: "Edit rate",
    addRate: "Add rate",
    purchase: "Purchase rate",
    pack: "Pack",
    previous: "Previous rate",
    updated: "Last updated",
    mahajan: "Mahajan",
    discount: "discount",
    back: "Back",
    more: "Show more",
    noMatches: "No matching products.",
    missing: "Product or category unavailable.",
    saved: "Saved rates may be out of date.",
    online: "Online",
    offline: "Offline",
    last: "Last sync",
    sync: "Sync now",
    syncing: "Syncing…",
    ready: "Ready offline",
    empty: "Sign in online and sync once to view the purchase diary offline.",
    denied: "Sign in with an active shop account.",
    reconnect: "Connect to the internet for edits and settings.",
    retry: "Could not refresh. Saved rates are still available.",
    signIn: "Sign in",
    logout: "Sign out",
    storage: "The browser could not save the diary. Open the online catalogue.",
    onlineBrowse: "Online catalogue",
    switch: "Hindi",
    switching: "Switch to Hindi",
    signedOut: "Saved data cleared. Sign in online to reopen the diary.",
  },
  hi: {
    home: "होम",
    all: "सामान",
    rates: "खरीद भाव",
    settings: "सेटिंग्स",
    title: "खरीद रजिस्टर",
    categories: "श्रेणियाँ",
    search: "नाम, ब्रांड या बोलचाल का नाम खोजें",
    add: "सामान जोड़ें",
    update: "खरीद भाव बदलें",
    edit: "सामान बदलें",
    editRate: "भाव बदलें",
    addRate: "भाव जोड़ें",
    purchase: "खरीद भाव",
    pack: "पैक",
    previous: "पिछला भाव",
    updated: "आखिरी बदलाव",
    mahajan: "महाजन",
    discount: "छूट",
    back: "वापस",
    more: "और दिखाएँ",
    noMatches: "कोई सामान नहीं मिला।",
    missing: "सामान या श्रेणी उपलब्ध नहीं है।",
    saved: "सेव किए हुए भाव पुराने हो सकते हैं।",
    online: "ऑनलाइन",
    offline: "ऑफलाइन",
    last: "आखिरी सिंक",
    sync: "अभी सिंक करें",
    syncing: "सिंक हो रहा है…",
    ready: "ऑफलाइन के लिए तैयार",
    empty: "ऑफलाइन देखने के लिए पहले ऑनलाइन साइन इन करके सिंक करें।",
    denied: "दुकान के चालू खाते से साइन इन करें।",
    reconnect: "बदलाव और सेटिंग्स के लिए इंटरनेट जोड़ें।",
    retry: "सिंक नहीं हुआ। सेव किए हुए भाव देख सकते हैं।",
    signIn: "साइन इन",
    logout: "साइन आउट",
    storage: "डायरी सेव नहीं हुई। ऑनलाइन सूची खोलें।",
    onlineBrowse: "ऑनलाइन सूची",
    switch: "English",
    switching: "अंग्रेज़ी में बदलें",
    signedOut: "सेव किया डेटा हट गया। डायरी खोलने के लिए ऑनलाइन साइन इन करें।",
  },
};
const tiles = {
  rasan: ["🌾", "tile-1"],
  "daily-use": ["🧺", "tile-2"],
  tobacco: ["🍃", "tile-3"],
  "snacks-toffee": ["🍬", "tile-4"],
  cosmetics: ["🧴", "tile-5"],
  "pooja-samagri": ["🪔", "tile-6"],
  "general-items": ["📦", "tile-7"],
  "rakesh-masala": ["🏷️", "tile-8"],
  "oil-refine": ["🫗", "tile-9"],
};
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const main = document.querySelector("#diary");
const status = document.querySelector("#status");
const nav = document.querySelector("#nav");
const syncButton = document.querySelector("#sync");
const switchButton = document.querySelector("#language");
let snapshot,
  index = [],
  products = new Map(),
  rates = new Map(),
  language = "en";
let phase = "loading",
  refreshing,
  lastAttempt = 0,
  expiry,
  updateNumber = 0,
  limit = 40;
let editEventSeen = false,
  started = false;

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text !== null && text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  return node;
}
function append(node, ...children) {
  node.append(...children.filter(Boolean));
  return node;
}
const button = (text, fn, cls = "") => {
  const node = element("button", text, { type: "button", class: cls });
  node.addEventListener("click", fn);
  return node;
};
const link = (text, href, cls = "") => element("a", text, { href, class: cls });
const onlineLink = (text, href, cls = "action") =>
  navigator.onLine ? link(text, href, cls) : null;
const label = (row) => row[`name_${language}`] ?? row.name_en ?? row.name_hi;
const date = (value) =>
  new Intl.DateTimeFormat(`${language}-IN`, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
const variant = (r) =>
  [
    r[`label_${language}`] ?? r.label_en ?? r.label_hi,
    r.size_value != null && r.size_unit
      ? `${r.size_value} ${r.size_unit}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storagePut(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Optional preference. */
  }
}
function url(values = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value) params.set(key, value);
  return "/diary.html" + (params.size ? "?" + params : "");
}
function page() {
  const params = new URLSearchParams(location.search),
    path = location.pathname.split("/").filter(Boolean);
  return {
    item: params.get("item") ?? (path[0] === "product" ? path[1] : null),
    category:
      params.get("category") ?? (path[0] === "catalogue" ? path[1] : null),
    q: params.get("q") ?? "",
    all: params.get("all") ?? (path[0] === "products" ? "1" : null),
    editing: ["edit", "prices", "manage", "staff", "sign-in"].includes(path[0]),
  };
}
function go(href) {
  history.pushState(null, "", href);
  limit = 40;
  render();
  window.scrollTo(0, 0);
}
function localLink(text, href, cls = "") {
  const item = link(text, href, cls);
  item.addEventListener("click", (event) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    go(href);
  });
  return item;
}

function prepare() {
  index = makeIndex(snapshot?.products ?? [], language);
  products = new Map(index.map((entry) => [entry.product.slug, entry]));
  rates = new Map();
  for (const rate of snapshot?.rates ?? []) {
    const list = rates.get(rate.product_slug) ?? [];
    if (!list.length) rates.set(rate.product_slug, list);
    list.push(rate);
  }
}
async function loadSaved() {
  const generation = ++updateNumber;
  let next;
  try {
    next = await savedDiary();
  } catch {
    phase = "storage";
  }
  if (generation !== updateNumber) return;
  if (next?.savedAt !== snapshot?.savedAt || next?.scope !== snapshot?.scope) {
    snapshot = next;
    if (snapshot && !storageGet("rajan-diary-language"))
      language = snapshot.language;
    prepare();
  }
  clearTimeout(expiry);
  if (snapshot)
    expiry = setTimeout(
      () => void loadSaved(),
      Math.max(0, snapshot.validUntil - Date.now() + 10),
    );
  render(true);
}
async function refresh({ force = false, afterEdit = false } = {}) {
  if (
    !started ||
    !navigator.onLine ||
    refreshing ||
    (!force && Date.now() - lastAttempt < 25_000)
  )
    return;
  if ((await diaryBlock()) === "logout") {
    try {
      await sendLogout();
    } catch {
      /* Remain signed out locally until online. */
    }
    phase = "signedOut";
    render();
    return;
  }
  if (refreshing) return;
  lastAttempt = Date.now();
  refreshing = true;
  renderStatus();
  const result = await syncDiary({ afterEdit });
  phase = result;
  refreshing = false;
  await loadSaved();
}
function renderStatus() {
  const t = words[language];
  syncButton.hidden = !snapshot || !navigator.onLine;
  syncButton.disabled = !!refreshing;
  syncButton.textContent = t.sync;
  const parts = [navigator.onLine ? t.online : t.offline];
  if (refreshing) parts.push(t.syncing);
  if (snapshot) {
    parts.push(`${t.last} ${date(snapshot.savedAt)}`);
    if (navigator.onLine && navigator.serviceWorker?.controller)
      parts.push(t.ready);
    if (!navigator.onLine || phase === "failed") parts.push(t.saved);
  }
  if (!snapshot && phase === "loading") parts.push(t.syncing);
  status.textContent = parts.join(" · ");
}
function renderNav(t, state) {
  nav.hidden = !snapshot;
  nav.replaceChildren(
    append(
      element("div", null, { class: "width nav-links" }),
      ...[
        [
          t.home,
          "⌂",
          "/diary.html",
          !state.all && !state.category && !state.item,
        ],
        [
          t.all,
          "▤",
          url({ all: 1 }),
          !!(state.all || state.category || state.item),
        ],
        [t.rates, "₹", "/prices", false],
        [t.settings, "⚙", "/staff", false],
      ].map(([title, icon, href, active]) => {
        let item = href.startsWith("/diary")
          ? localLink("", href)
          : onlineLink("", href, "");
        if (!item)
          item = button("", () => {
            status.textContent = t.reconnect;
          });
        if (active) item.setAttribute("aria-current", "page");
        return append(
          item,
          element("span", icon, { class: "nav-icon", "aria-hidden": "true" }),
          element("span", title),
        );
      }),
    ),
  );
}
function renderList(target, state, t, category) {
  const matches = searchIndex(index, state.q, category?.id);
  const rows = matches.slice(0, limit).map((product) => {
    const row = localLink(
      "",
      url({ ...state, item: product.slug, editing: null }),
      "row",
    );
    row.append(element("strong", productName(product, language)));
    for (const rate of rates.get(product.slug) ?? []) {
      if (rate.amount == null) continue;
      const caption = variant(rate),
        pack = packingText(rate);
      row.append(
        append(
          element("span", null, { class: "summary" }),
          caption && element("span", caption + " · "),
          element("strong", money.format(rate.amount)),
          pack && element("span", " / " + pack),
        ),
      );
    }
    return row;
  });
  target.replaceChildren(
    rows.length
      ? append(element("div", null, { class: "list" }), ...rows)
      : element("p", t.noMatches),
  );
  if (matches.length > limit)
    target.append(
      button(
        t.more,
        () => {
          limit += 40;
          renderList(target, state, t, category);
        },
        "more",
      ),
    );
}
function drawProduct(state, t) {
  const entry = products.get(state.item);
  const back = url({ ...state, item: null, editing: null });
  main.append(localLink("← " + t.back, back, "action"));
  if (!entry) {
    main.append(element("p", t.missing));
    return;
  }
  const p = entry.product;
  main.append(element("h1", entry.name));
  const brand = p[`brand_${language}`] ?? p.brand_en ?? p.brand_hi;
  if (brand) main.append(element("p", brand, { class: "muted" }));
  const edit = onlineLink(t.edit, "/edit/" + encodeURIComponent(p.slug));
  if (edit)
    main.append(append(element("div", null, { class: "actions" }), edit));
  for (const rate of rates.get(p.slug) ?? []) {
    const pack = append(
      element("article", null, { class: "pack" }),
      element("h2", variant(rate) || t.pack),
    );
    if (rate.amount != null) {
      const basis = packingText(rate);
      pack.append(
        append(
          element("section", null, { class: "purchase" }),
          element("h3", t.purchase),
          append(
            element("div", null, { class: "amount" }),
            element("strong", money.format(rate.amount), { class: "money" }),
            basis && element("span", "/ " + basis),
          ),
          rate.unit_cost != null &&
            rate.unit &&
            element("p", money.format(rate.unit_cost) + " / " + rate.unit, {
              class: "muted",
            }),
          rate.litre_cost != null &&
            rate.unit !== "L" &&
            element("p", money.format(rate.litre_cost) + " / L", {
              class: "muted",
            }),
          rate.mode === "discount" &&
            rate.mrp != null &&
            element(
              "p",
              `MRP ${money.format(rate.mrp)} · ${rate.discount}% ${t.discount}`,
              { class: "muted" },
            ),
        ),
      );
      const previous = rate.previous,
        previousBasis = previous && packingText(previous);
      const data = append(
        element("dl", null, { class: "details" }),
        ...[
          [
            t.previous,
            previous &&
              money.format(previous.amount) +
                (previousBasis ? " / " + previousBasis : "") +
                " · " +
                date(previous.date),
          ],
          [t.updated, rate.updated_at && date(rate.updated_at)],
          [t.mahajan, rate.mahajan],
        ].map(
          ([title, value]) =>
            value &&
            append(element("div"), element("dt", title), element("dd", value)),
        ),
      );
      pack.append(data);
    }
    const action = onlineLink(
      rate.amount != null ? t.editRate : t.addRate,
      "/prices/" +
        encodeURIComponent(p.slug) +
        "?variant=" +
        encodeURIComponent(rate.variant_id),
    );
    if (action) pack.append(action);
    main.append(pack);
  }
}
function render(preserveInput = false) {
  const t = words[language],
    state = page();
  document.documentElement.lang = language;
  renderStatus();
  renderNav(t, state);
  switchButton.hidden = false;
  switchButton.textContent = t.switch;
  switchButton.setAttribute("aria-label", t.switching);
  const active = preserveInput && document.activeElement?.id === "local-search";
  const caret = active ? document.activeElement.selectionStart : null;
  main.hidden = false;
  main.replaceChildren();
  main.setAttribute("aria-busy", String(!snapshot && phase === "loading"));
  if (!snapshot) {
    const message =
      {
        loading: t.syncing,
        denied: t.denied,
        storage: t.storage,
        failed: t.empty,
        signedOut: t.signedOut,
      }[phase] ?? t.empty;
    main.append(element("h1", t.title), element("p", message));
    if (navigator.onLine)
      main.append(
        link(
          phase === "storage" ? t.onlineBrowse : t.signIn,
          phase === "storage" ? "/products" : "/sign-in",
          "action",
        ),
      );
    return;
  }
  if (state.editing)
    main.append(
      element("p", t.reconnect),
      localLink(t.home, "/diary.html", "action"),
    );
  if (state.item) {
    drawProduct(state, t);
    return;
  }
  const category = snapshot.categories.find((c) => c.slug === state.category);
  if (state.category && !category) main.append(element("p", t.missing));
  main.append(
    element("h1", category ? label(category) : state.all ? t.all : t.title),
  );
  const field = element("input", null, {
    id: "local-search",
    class: "search",
    type: "text",
    inputmode: "search",
    autocomplete: "off",
    maxlength: "120",
    placeholder: t.search,
    "aria-label": t.search,
  });
  field.value = state.q;
  const list = element("section", null, { "aria-label": t.all });
  const home = element("section");
  field.addEventListener("input", () => {
    state.q = field.value;
    limit = 40;
    history.replaceState(null, "", url({ ...state, editing: null }));
    home.hidden = !!state.q;
    if (category || state.all || state.q) renderList(list, state, t, category);
    else list.replaceChildren();
  });
  main.append(field);
  if (category) {
    const add = onlineLink(
      t.add,
      "/edit?category=" + encodeURIComponent(category.slug),
      "action primary",
    );
    if (add)
      main.append(append(element("div", null, { class: "actions" }), add));
  }
  if (!category && !state.all) {
    home.hidden = !!state.q;
    const actions = append(
      element("div", null, { class: "actions" }),
      onlineLink(t.add, "/edit", "action primary"),
      onlineLink(t.update, "/prices"),
    );
    const grid = element("div", null, { class: "grid" });
    for (const entry of snapshot.categories) {
      const [icon, tone] = tiles[entry.slug] ?? ["📦", "tile-0"];
      const tile = localLink(
        "",
        url({ category: entry.slug }),
        "category " + tone,
      );
      grid.append(
        append(
          tile,
          element("span", icon, { class: "icon", "aria-hidden": "true" }),
          element("span", label(entry)),
        ),
      );
    }
    home.append(
      actions,
      element("h2", t.categories),
      grid,
      append(
        element("div", null, { class: "actions" }),
        button(t.logout, async () => {
          main.hidden = true;
          phase = "signedOut";
          await clearDiary("logout").catch(() => {});
          await loadSaved();
          if (navigator.onLine) void refresh({ force: true });
        }),
      ),
    );
  }
  main.append(home, list);
  if (category || state.all || state.q) renderList(list, state, t, category);
  if (active) {
    field.focus({ preventScroll: true });
    if (caret != null) field.setSelectionRange(caret, caret);
  }
}
syncButton.addEventListener("click", () => void refresh({ force: true }));
switchButton.addEventListener("click", () => {
  language = language === "en" ? "hi" : "en";
  storagePut("rajan-diary-language", language);
  document.cookie = `catalogue-language=${language};path=/;max-age=31536000;SameSite=Lax`;
  prepare();
  render(true);
});
window.addEventListener("popstate", () => {
  limit = 40;
  render();
});
window.addEventListener("online", () => void refresh({ force: true }));
window.addEventListener("offline", () => {
  phase = "offline";
  render(true);
});
window.addEventListener("pageshow", () => {
  void loadSaved();
  void refresh();
});
window.addEventListener("pagehide", () => {
  main.hidden = true;
  main.replaceChildren();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    void loadSaved();
    void refresh();
  }
});
onDiaryChange(() => void loadSaved());
window.addEventListener("storage", (event) => {
  if (event.key === "rajan-diary-edit") {
    editEventSeen = true;
    void refresh({ force: true, afterEdit: true });
  }
});
setInterval(() => {
  if (!document.hidden) {
    void loadSaved();
    void refresh({ afterEdit: editEventSeen });
    editEventSeen = false;
  }
}, 300_000);

try {
  if (!navigator.onLine) phase = "offline";
  language = storageGet("rajan-diary-language") === "hi" ? "hi" : "en";
  if (new URLSearchParams(location.search).get("session") === "ready") {
    await finishLogin();
    history.replaceState(null, "", url(page()));
  }
  await loadSaved();
  started = true;
  const block = await diaryBlock();
  if (block === "logout") phase = "signedOut";
  else if (block) phase = "denied";
  render();
  if ("serviceWorker" in navigator && isSecureContext) {
    navigator.serviceWorker.addEventListener("controllerchange", renderStatus);
    navigator.serviceWorker
      .register("/diary-sw.js", { scope: "/" })
      .catch(() => {});
  }
  await refresh({
    force: true,
    afterEdit: storageGet("rajan-diary-edit") !== null,
  });
} catch {
  phase = "storage";
  render();
}
