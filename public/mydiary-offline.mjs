import {
  clearDiary,
  savedDiary,
  sendLogout,
  syncDiary,
  onDiaryChange,
  diaryBlock,
} from "./diary-store.mjs";
import { findNotebook, indexNotebook } from "./mydiary-data.mjs";

const base = "/mydiary";
const main = document.querySelector("main");
const search = document.querySelector("input");
const searchForm = document.querySelector("form");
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
  index = [],
  indexDate,
  expiry,
  refreshStatus = "",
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
  const row = node("li", null, "md-row md-tone-" + tone);
  const info = link("", base + "/" + entry.id, "md-name-link");
  const unit = node("small", entry.unit_label ?? "Unit unknown");
  if (entry.mrp_enabled) unit.append(node("span", " · MRP based", "md-mrp"));
  const identity = name + ", " + (entry.unit_label ?? "unit unknown");
  info.setAttribute("aria-label", identity);
  info.append(node("strong", name), unit);
  const side = node("div", null, "md-rate-side");
  const hasRate = entry.amount !== null;
  const rate = hasRate ? formatMoney.format(entry.amount) : "Add Rate";
  const rateLink = link(rate, base + "/" + entry.id + "/rate", "md-rate");
  rateLink.setAttribute(
    "aria-label",
    (hasRate ? "Edit rate for " : "Add rate for ") +
      identity +
      (hasRate ? ", " + rate : ""),
  );
  side.append(
    rateLink,
    node(
      "small",
      entry.purchase_date
        ? formatDate.format(new Date(entry.purchase_date + "T12:00:00Z"))
        : hasRate
          ? "Date unknown"
          : "No purchase yet",
    ),
  );
  row.append(info, side);
  return row;
}

function display() {
  const url = new URL(location.href);
  const offline = !navigator.onLine;
  const indicator = document.querySelector("#connectivity");
  indicator.classList.toggle("md-offline", offline);
  indicator.replaceChildren(
    node("i"),
    document.createTextNode(offline ? "Offline" : "Online"),
  );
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
    main.append(
      node("h1", "Home", "md-visually-hidden"),
      link("Add Product", base + "/new", "md-primary md-home-add"),
    );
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
  let matches = snapshot.entries;
  let title = "All Products";
  if (query) {
    title = "Search results";
    matches = findNotebook(index, query);
  } else if (product) {
    title = product.display_name ?? "Product";
    matches = [product];
  } else if (root) {
    title = folderId ? (folder?.name ?? "Subcategory unavailable") : root.name;
    const ids = new Set(
      snapshot.locations
        .filter(
          (location) =>
            location.root_key === rootKey &&
            location.folder_id === (folderId || null),
        )
        .map((location) => location.entry_id),
    );
    matches = matches.filter((entry) => ids.has(entry.id));
  }
  main.append(node("h1", title));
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
  rows.append(...matches.slice(0, limit).map(cart));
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
  if (matches.length > limit) {
    const more = node("button", "Show more", "md-outline");
    more.onclick = () => {
      limit += 40;
      display();
    };
    main.append(more);
  }
}

async function load() {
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
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  localSearch();
});
window.addEventListener("online", () => void syncNow());
window.addEventListener("offline", () => void load());
window.addEventListener("pageshow", () => void load());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void load();
});
onDiaryChange(() => void load());
search.value = new URL(location.href).searchParams.get("q") ?? "";
await load();
