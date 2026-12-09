const uuid = (value) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const text = (value) => typeof value === "string";
const nullableText = (value) => value === null || text(value);
const decimal = (value) =>
  value === null || (text(value) && /^\d+(?:\.\d+)?$/.test(value));
const date = (value) =>
  value === null ||
  (text(value) &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + "T00:00:00Z")) &&
    new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value);
const roots = ["rashan", "general", "pooja", "snacks", "tobacco", "mrp"];

export function olderSnapshot(candidate, stored) {
  const difference = Date.parse(candidate) - Date.parse(stored);
  if (difference !== 0) return difference < 0;
  // Date.parse drops PostgreSQL's sub-millisecond timestamp precision.
  const fraction = (value) =>
    (value.match(/\.(\d+)(?:Z|[+-])/i)?.[1] ?? "").padEnd(6, "0").slice(3, 6);
  return fraction(candidate) < fraction(stored);
}

export function validNotebook(data) {
  if (
    !data ||
    data.version !== 2 ||
    !text(data.generatedAt) ||
    !Number.isFinite(Date.parse(data.generatedAt)) ||
    !/^[a-f0-9]{64}$/.test(data.scope ?? "")
  )
    return false;
  for (const key of ["roots", "folders", "entries", "locations"]) {
    if (
      !Array.isArray(data[key]) ||
      data[key].length !== data.counts?.[key] ||
      !data[key].every((item) => item && typeof item === "object")
    )
      return false;
  }
  if (
    data.roots.length !== roots.length ||
    new Set(data.roots.map((root) => root.root_key)).size !== roots.length ||
    !data.roots.every(
      (root) =>
        roots.includes(root.root_key) && uuid(root.id) && text(root.name),
    )
  )
    return false;
  const folders = new Map(
    data.folders.map((folder) => [folder.id, folder.root_key]),
  );
  if (
    folders.size !== data.folders.length ||
    !data.folders.every(
      (folder) =>
        uuid(folder.id) && roots.includes(folder.root_key) && text(folder.name),
    )
  )
    return false;
  const entries = new Set(data.entries.map((entry) => entry.id));
  if (
    entries.size !== data.entries.length ||
    !data.entries.every(
      (entry) =>
        uuid(entry.id) &&
        nullableText(entry.display_name) &&
        nullableText(entry.unit_label) &&
        decimal(entry.amount) &&
        decimal(entry.remembered_mrp ?? null) &&
        decimal(entry.remembered_discount ?? null) &&
        date(entry.purchase_date) &&
        typeof entry.mrp_enabled === "boolean" &&
        Array.isArray(entry.aliases) &&
        entry.aliases.every(text),
    )
  )
    return false;
  const edges = new Set();
  const placed = new Set();
  for (const location of data.locations) {
    if (
      !entries.has(location.entry_id) ||
      !roots.includes(location.root_key) ||
      (location.folder_id !== null &&
        folders.get(location.folder_id) !== location.root_key)
    )
      return false;
    const key = [location.entry_id, location.root_key, location.folder_id].join(
      "/",
    );
    if (edges.has(key)) return false;
    edges.add(key);
    placed.add(location.entry_id);
  }
  return placed.size === entries.size;
}

const folded = (value) => value.normalize().trim().toLowerCase();

export function indexNotebook(entries) {
  return entries.map((entry) => ({
    entry,
    name: folded(entry.display_name ?? ""),
    terms: folded(
      [entry.display_name, entry.unit_label, ...entry.aliases]
        .filter(Boolean)
        .join(" "),
    ),
  }));
}

export function findNotebook(index, query, offset = 0, limit = Infinity) {
  const phrase = folded(query);
  const terms = phrase.split(/\s+/).filter(Boolean);
  const starting = [];
  const containing = [];
  const aliases = [];
  const end = offset + limit;
  for (const { entry, name, terms: searchable } of index) {
    if (name.startsWith(phrase)) starting.push(entry);
    else if (name.includes(phrase)) {
      if (containing.length < end) containing.push(entry);
    } else if (
      aliases.length < end &&
      terms.every((term) => searchable.includes(term))
    ) {
      aliases.push(entry);
    }
    if (starting.length >= end) break;
  }
  return starting.concat(containing, aliases).slice(offset, end);
}

export function browseNotebook(snapshot, index, query, place, page, pageSize) {
  const offset = (page - 1) * pageSize;
  if (query) {
    const matches = findNotebook(index, query, offset, pageSize + 1);
    return {
      entries: matches.slice(0, pageSize),
      more: matches.length > pageSize,
    };
  }
  if (!place) {
    return {
      entries: snapshot.entries.slice(offset, offset + pageSize),
      more: snapshot.entries.length > offset + pageSize,
    };
  }
  const ids = new Set();
  for (const edge of snapshot.locations) {
    if (
      edge.root_key === place.root &&
      (place.folder === null || edge.folder_id === place.folder)
    )
      ids.add(edge.entry_id);
  }
  const entries = [];
  let skipped = 0;
  for (const entry of snapshot.entries) {
    if (!ids.has(entry.id)) continue;
    if (skipped < offset) {
      skipped++;
      continue;
    }
    if (entries.length === pageSize) return { entries, more: true };
    entries.push(entry);
  }
  return { entries, more: false };
}
