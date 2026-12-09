import {
  clearDiary,
  savedDiary,
  sendLogout,
  syncDiary,
  onDiaryChange,
  diaryBlock,
} from "./diary-store-v3.mjs";
import { browseNotebook, indexNotebook } from "./mydiary-data.mjs";

const base = "/mydiary";
const main = document.querySelector("main");
const search = document.querySelector("input");
const indicator = document.querySelector("#connectivity");
const add = document.querySelector(".md-plus");
const icons = {
  rashan: "🍚",
  general: "🛍️",
  pooja: "🪔",
  snacks: "🍪",
  tobacco: "🚬",
  mrp: "🏷️",
};
const formatMoney = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const formatDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});
let snapshot,
  loading,
  syncing = false,
  index = [],
  indexDate,
  expiry,
  refreshStatus = "",
  manual = false,
  connectionMessage = "",
  limit = 40,
  scheduled;

function node(name, value, className) {
  const element = document.createElement(name);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function link(title, href, className) {
  const a = node("a", title, className);
  a.href = href;
  return a;
}

function cart(entry) {
  const name = entry.display_name ?? "Name needs review";
  const tone = Array.from(name.normalize().trim().toLowerCase()).reduce(
    (hash, char) => (hash * 31 + char.codePointAt(0)) % 5,
    0,
  );
  const row = node(
    "li",
    null,
    "md-row md-tone-" + tone + (entry.mrp_enabled ? " md-row-mrp" : ""),
  );
  const info = link("", base + "/" + entry.id, "md-name-link");
  const unit = node("small", entry.unit_label ?? "Unit unknown");
  const identity = name + ", " + (entry.unit_label ?? "unit unknown");
  info.setAttribute("aria-label", identity);
  info.append(node("strong", name), unit);
  const side = node("div", null, "md-rate-side");
  const hasRate = entry.amount !== null;
  function rateBox(field, amount) {
    const rate =
      amount != null
        ? formatMoney.format(amount)
        : entry.mrp_enabled
          ? "—"
          : "Add Rate";
    const button = node("button", null, "md-rate");
    button.type = "button";
    button.setAttribute(
      "aria-label",
      (entry.mrp_enabled
        ? "Edit " + field.toLowerCase() + " for "
        : hasRate
          ? "Edit rate for "
          : "Add rate for ") +
        identity +
        ", " +
        rate,
    );
    if (entry.mrp_enabled) button.append(node("span", field));
    button.append(node("strong", rate));
    button.onclick = () => void connectToEdit();
    return button;
  }
  const rate = rateBox("Purchase rate", entry.amount);
  const boxes = entry.mrp_enabled ? node("div", null, "md-price-pair") : rate;
  if (entry.mrp_enabled)
    boxes.append(rate, rateBox("MRP", entry.remembered_mrp));
  side.append(
    boxes,
    node(
      "small",
      entry.purchase_date
        ? formatDate.format(new Date(entry.purchase_date + "T12:00:00Z"))
        : hasRate
          ? "Date unknown"
          : "No current rate",
    ),
  );
  row.append(info, side);
  return row;
}

function display() {
  const url = new URL(location.href);
  const offline = !navigator.onLine;
  const online = manual && !offline;
  indicator.classList.toggle("md-offline", !online);
  indicator.setAttribute("aria-pressed", String(online));
  const dot = node("i");
  dot.setAttribute("aria-hidden", "true");
  indicator.replaceChildren(
    dot,
    document.createTextNode(online ? "Online" : "Offline"),
  );
  const place = url.searchParams.get("place");
  add.href =
    base +
    "/new" +
    (place
      ? "?" +
        new window.URLSearchParams({ place, from: url.pathname + url.search })
      : "");
  const path = url.pathname;
  const query = search.value.trim();
  const settings = !query && path === base + "/settings";
  const home =
    !query &&
    ["/diary.html", "/mydiary-offline.html", base + "/home"].includes(path);
  const editing = !query && /\/(new|rate|edit)$/.test(path);
  main.replaceChildren(
    node(
      "p",
      snapshot
        ? "Saved data may be out of date."
        : "Offline data is unavailable. Connect and sign in to sync.",
      "md-sync-warning",
    ),
  );

  if (connectionMessage) {
    const message = node("p", connectionMessage, "md-sync-warning");
    message.setAttribute("role", "status");
    main.append(message);
  }

  if (settings) {
    main.append(node("h1", "Settings"), node("h2", "Sync Data"));
    const detail = node(
      "p",
      refreshStatus ||
        (snapshot ? "Ready offline" : "Offline data unavailable"),
    );
    detail.setAttribute("role", "status");
    main.append(
      detail,
      node(
        "p",
        "Last successful sync " +
          (snapshot
            ? formatDate.format(snapshot.savedAt) +
              " · " +
              new Intl.DateTimeFormat("en-IN", {
                timeStyle: "short",
                timeZone: "Asia/Kolkata",
              }).format(snapshot.savedAt)
            : "—"),
      ),
    );
    const sync = node("button", "Sync Now", "md-outline");
    sync.disabled = offline;
    sync.onclick = () => void syncNow();
    const signOut = node("button", "Sign Out", "md-outline");
    signOut.onclick = async () => {
      await clearDiary("logout");
      try {
        if (navigator.onLine) await sendLogout();
      } catch {
        /* Retry after reconnect. */
      }
      refreshStatus = "Signed out on this device.";
      await load();
    };
    main.append(sync, document.createTextNode(" "), signOut);
    return;
  }

  if (editing) {
    main.append(
      node("h1", "Connect to edit"),
      node(
        "p",
        "An internet connection and an active shop session are required to save changes.",
        "md-empty",
      ),
      link("Back to products", base, "md-outline"),
    );
    return;
  }
  if (!snapshot) {
    main.append(
      node("h1", "myDiary"),
      link("Sign in", "/sign-in", "md-outline"),
    );
    return;
  }
  if (home) {
    main.append(node("h1", "Home", "md-visually-hidden"));
    const tiles = node("ul", null, "md-tiles");
    tiles.setAttribute("aria-label", "Main categories");
    for (const root of snapshot.roots) {
      const tile = link(
        "",
        base + "?place=" + root.root_key,
        "md-tile md-tile-" + root.root_key,
      );
      const art = node("span", icons[root.root_key]);
      art.setAttribute("aria-hidden", "true");
      tile.append(art, node("strong", root.name));
      const item = node("li");
      item.append(tile);
      tiles.append(item);
    }
    main.append(tiles);
    return;
  }

  const [rootKey, folderId] = (url.searchParams.get("place") ?? "").split("/");
  const root = snapshot.roots.find((category) => category.root_key === rootKey);
  const folder = snapshot.folders.find(
    (sub) => sub.id === folderId && sub.root_key === rootKey,
  );
  const product =
    !query && snapshot.entries.find((entry) => path === base + "/" + entry.id);
  const target =
    !query && root ? { root: rootKey, folder: folderId || null } : null;
  const { entries, more: hasMore } = browseNotebook(
    snapshot,
    index,
    query,
    target,
    1,
    limit,
  );
  const matches = product ? [product] : entries;
  const title = query
    ? "Search results"
    : product
      ? (product.display_name ?? "Product")
      : folderId
        ? (folder?.name ?? "Subcategory unavailable")
        : (root?.name ?? "All Products");
  main.append(node("h1", title));
  if (!root && !product && !query) {
    const categories = node("nav", null, "md-chips");
    categories.setAttribute("aria-label", "Main categories");
    for (const category of snapshot.roots)
      categories.append(
        link(category.name, base + "?place=" + category.root_key),
      );
    main.append(categories);
  }
  if (root && !folderId && !query) {
    const folders = node("nav", null, "md-chips md-folders");
    for (const child of snapshot.folders.filter(
      (sub) => sub.root_key === rootKey,
    ))
      folders.append(
        link(child.name, base + "?place=" + rootKey + "/" + child.id),
      );
    main.append(folders);
  }
  const rows = node("ul", null, "md-list");
  rows.setAttribute("aria-label", "Products");
  rows.append(...matches.map(cart));
  main.append(rows);
  if (!matches.length)
    main.append(
      node(
        "p",
        query
          ? "No products match this search."
          : "No products in this list yet.",
        "md-empty",
      ),
    );
  if (!product && hasMore) {
    const more = node("button", "Show more", "md-outline");
    more.onclick = () => {
      limit += 40;
      display();
    };
    main.append(more);
  }
}

function load() {
  return (loading ??= readSnapshot().finally(() => {
    loading = null;
  }));
}

async function readSnapshot() {
  snapshot = await savedDiary(2).catch(() => null);
  clearTimeout(expiry);
  if (snapshot) {
    const key = snapshot.scope + "|" + snapshot.generatedAt;
    if (indexDate !== key) index = indexNotebook(snapshot.entries);
    indexDate = key;
    expiry = setTimeout(
      () => void load(),
      Math.min(
        72 * 60 * 60 * 1000,
        Math.max(1, snapshot.validUntil - Date.now()),
      ),
    );
  } else {
    index = [];
    indexDate = null;
    search.value = "";
  }
  display();
}

async function syncNow() {
  if (syncing || !navigator.onLine) return;
  syncing = true;
  try {
    if ((await diaryBlock()) === "logout") {
      await sendLogout();
      await load();
      return;
    }
    refreshStatus = "Syncing…";
    display();
    const result = await syncDiary({ version: 2, afterEdit: true });
    refreshStatus =
      result === "saved"
        ? "Ready offline"
        : result === "failed"
          ? "Sync failed. Last valid copy kept."
          : "";
  } catch {
    refreshStatus = "Sync unavailable.";
  } finally {
    syncing = false;
  }
  await load();
}

function localSearch() {
  limit = 40;
  display();
}
search.addEventListener("input", () => {
  cancelAnimationFrame(scheduled);
  scheduled = requestAnimationFrame(localSearch);
});
function connectToEdit() {
  connectionMessage = navigator.onLine
    ? "Reopen myDiary to edit and save."
    : "Connect to the internet to edit or sync.";
  display();
}

indicator.onclick = () => {
  if (!navigator.onLine) {
    void connectToEdit();
    return;
  }
  connectionMessage = "";
  manual = !manual;
  if (manual) void syncNow();
  else display();
};

document.addEventListener("click", (event) => {
  if (
    event.defaultPrevented ||
    event.button ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey
  )
    return;
  const anchor = event.target.closest("a[href]");
  if (!anchor) return;
  const url = new URL(anchor.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(base)) return;
  if (anchor === add) {
    if (!navigator.onLine) {
      event.preventDefault();
      void connectToEdit();
    }
    return;
  }
  if (url.pathname === base || url.pathname.startsWith(base + "/")) {
    event.preventDefault();
    window.history.pushState(null, "", url);
    connectionMessage = "";
    search.value = url.searchParams.get("q") ?? "";
    localSearch();
    window.scrollTo(0, 0);
  }
});
window.addEventListener("popstate", () => {
  search.value = new URL(location.href).searchParams.get("q") ?? "";
  localSearch();
});
window.addEventListener("online", async () => {
  if ((await diaryBlock().catch(() => null)) === "logout")
    await sendLogout().catch(() => {});
  connectionMessage = "";
  await load();
  if (manual || !snapshot) void syncNow();
});
window.addEventListener("offline", () => void load());
window.addEventListener("pageshow", () => void load());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void load();
});
onDiaryChange(() => void load());
search.value = new URL(location.href).searchParams.get("q") ?? "";
await load();
