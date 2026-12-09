import test from "node:test";
import assert from "node:assert/strict";
import {
  browseNotebook,
  findNotebook,
  indexNotebook,
  olderSnapshot,
  validNotebook,
} from "../public/mydiary-data.mjs";

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const fixture = () => ({
  version: 2,
  scope: "a".repeat(64),
  generatedAt: "2031-01-01T00:00:00.000002Z",
  counts: { roots: 6, folders: 1, entries: 1, locations: 2 },
  roots: ["rashan", "general", "pooja", "snacks", "tobacco", "mrp"].map(
    (root_key, order) => ({ id: id(order), root_key, name: root_key }),
  ),
  folders: [{ id: id(7), root_key: "mrp", name: "Rakesh Masala" }],
  entries: [
    {
      id: id(8),
      display_name: "Fixture Chini",
      unit_label: "50 kg bag",
      aliases: ["sugar"],
      amount: "0.00",
      purchase_date: null,
      mrp_enabled: true,
    },
  ],
  locations: [
    { entry_id: id(8), root_key: "rashan", folder_id: null },
    { entry_id: id(8), root_key: "mrp", folder_id: id(7) },
  ],
});

test("rejects unsupported versions, broken references, duplicates and invalid purchase dates", () => {
  assert(validNotebook(fixture()));
  for (const mutate of [
    (data) => {
      data.version = 1;
    },
    (data) => {
      data.counts.entries++;
    },
    (data) => {
      data.locations[1].root_key = "rashan";
    },
    (data) => {
      data.locations[1] = { ...data.locations[0] };
    },
    (data) => {
      data.entries[0].purchase_date = "2031-02-31";
    },
  ]) {
    const data = fixture();
    mutate(data);
    assert.equal(validNotebook(data), false);
  }
});

test("searches names, aliases and units once per entry and compares timestamps below a millisecond", () => {
  const index = indexNotebook(fixture().entries);
  for (const query of ["chini bag", "sugar kg", "50 kg"])
    assert.equal(findNotebook(index, query).length, 1);
  assert.equal(findNotebook(index, "unmatched").length, 0);
  assert(
    olderSnapshot(
      "2031-01-01T00:00:00.003011Z",
      "2031-01-01T00:00:00.003022+00:00",
    ),
  );
  assert(
    !olderSnapshot(
      "2031-01-01T00:00:00.003023+00:00",
      "2031-01-01T00:00:00.003022Z",
    ),
  );
});

test("ranks case-insensitive name prefixes before other name matches and aliases", () => {
  const [entry] = fixture().entries;
  const matching = [
    { ...entry, display_name: "A Chini", aliases: [] },
    { ...entry, display_name: "B Sugar", aliases: ["chini"] },
    { ...entry, display_name: "Chini Fine", aliases: [] },
  ];
  const index = indexNotebook(matching);
  assert.deepEqual(findNotebook(index, "cHiNi"), [
    matching[2],
    matching[0],
    matching[1],
  ]);
  assert.deepEqual(findNotebook(index, "chini", 1, 1), [matching[0]]);
});

test("local pages preserve snapshot order, category placement and the next-page signal", () => {
  const data = fixture();
  const [first] = data.entries;
  const second = { ...first, id: id(9) };
  const third = { ...first, id: id(10) };
  data.entries.push(second, third);
  data.locations.push(
    { entry_id: first.id, root_key: "mrp", folder_id: null },
    { entry_id: third.id, root_key: "rashan", folder_id: null },
  );
  const index = indexNotebook(data.entries);

  assert.deepEqual(browseNotebook(data, index, "sugar", null, 2, 1), {
    entries: [second],
    more: true,
  });
  assert.deepEqual(
    browseNotebook(data, index, "", { root: "rashan", folder: null }, 2, 1),
    {
      entries: [third],
      more: false,
    },
  );
  for (const folder of [null, id(7)]) {
    assert.deepEqual(
      browseNotebook(data, index, "", { root: "mrp", folder }, 1, 10),
      { entries: [first], more: false },
    );
  }
  assert.deepEqual(browseNotebook(data, index, "", null, 4, 1), {
    entries: [],
    more: false,
  });
});
