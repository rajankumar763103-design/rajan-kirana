"""Validate the Phase 02 catalogue interchange files without printing shop data."""

import argparse
import csv
import re
import sys
from decimal import Decimal
from pathlib import Path
from unicodedata import normalize

CATEGORIES = (
    "Rasan",
    "Daily Use",
    "Tobacco",
    "Snacks & Toffee",
    "Cosmetics",
    "Pooja Samagri",
    "General Items",
    "Rakesh Masala",
)
STATUSES = {"notepad_listed", "additional_candidate", "owner_confirmed"}
UNITS = {"g", "kg", "ml", "L", "count"}
PRICES = ("pack_denomination_inr", "mrp_inr", "retail_inr", "wholesale_inr", "reported_price_inr")
PACK_FIELDS = ("size_value", "size_unit", "pack_description", *PRICES)
HEADERS = {
    "products.csv": ("product_id", "category", "name", "hindi_name", "brand", "source_status"),
    "variants.csv": ("variant_id", "product_id", *PACK_FIELDS, "source_status"),
    "aliases.csv": ("product_id", "alias"),
}
IDENTIFIER = re.compile(r"[A-Za-z][A-Za-z0-9_-]*")
NUMBER = re.compile(r"[0-9]+(?:\.[0-9]+)?")
INR = re.compile(r"[0-9]+(?:\.[0-9]{1,2})?")


def normal(text):
    return " ".join(normalize("NFC", text).casefold().split())


def read_rows(directory, filename, errors):
    with (directory / filename).open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        fields = HEADERS[filename]
        if tuple(next(reader, ())) != fields:
            errors.append(f"{filename}: invalid header")
            return
        for cells in reader:
            where = f"{filename}:{reader.line_num}"
            if len(cells) != len(fields):
                errors.append(f"{where}: expected {len(fields)} columns")
                continue
            if any(cell != cell.strip() for cell in cells):
                errors.append(f"{where}: trim surrounding whitespace")
            yield where, dict(zip(fields, cells))


def check_key(seen, key, where, label, errors):
    if key in seen:
        errors.append(f"{where}: duplicate {label} (first at {seen[key]})")
    else:
        seen[key] = where


def validate(directory):
    errors = []
    products, variant_ids, packs, aliases = {}, {}, {}, {}
    product_ids = {}
    for where, row in read_rows(directory, "products.csv", errors):
        product_id = row["product_id"]
        if not IDENTIFIER.fullmatch(product_id):
            errors.append(f"{where}: invalid product_id")
        check_key(product_ids, product_id, where, "product_id", errors)
        if row["category"] not in CATEGORIES:
            errors.append(f"{where}: category is outside the approved list")
        if not (row["name"] or row["hindi_name"]):
            errors.append(f"{where}: supply at least one product name")
        if row["source_status"] not in STATUSES:
            errors.append(f"{where}: invalid source_status")
        products.setdefault(product_id, row["source_status"])

    for where, row in read_rows(directory, "variants.csv", errors):
        variant_id, product_id = row["variant_id"], row["product_id"]
        if not IDENTIFIER.fullmatch(variant_id):
            errors.append(f"{where}: invalid variant_id")
        check_key(variant_ids, variant_id, where, "variant_id", errors)
        if product_id not in products:
            errors.append(f"{where}: unknown product_id")
        if row["source_status"] not in STATUSES:
            errors.append(f"{where}: invalid source_status")
        if products.get(product_id) == "additional_candidate" and row["source_status"] != "additional_candidate":
            errors.append(f"{where}: resolve candidate parent before promoting this variant")
        for field in PRICES:
            if row[field] and not INR.fullmatch(row[field]):
                errors.append(f"{where}: {field} must be a non-negative INR amount with up to two decimals")
        if not any(row[field] for field in PACK_FIELDS):
            errors.append(f"{where}: variant needs at least one observed pack detail or price")
        size, unit = row["size_value"], row["size_unit"]
        if bool(size) != bool(unit) or (unit and unit not in UNITS):
            errors.append(f"{where}: supply a size and approved unit together")
            continue
        measured = Decimal(0)
        if size:
            if not NUMBER.fullmatch(size) or Decimal(size) <= 0:
                errors.append(f"{where}: size must be a positive decimal")
                continue
            measured = Decimal(size)
            if unit == "count" and measured != measured.to_integral_value():
                errors.append(f"{where}: count must be a whole number")
            if unit in ("kg", "L"):
                unit = {"kg": "g", "L": "ml"}[unit]
                measured = measured.scaleb(3)
        denomination = row["pack_denomination_inr"]
        if denomination and not INR.fullmatch(denomination):
            continue
        key = (product_id, measured, unit, normal(row["pack_description"]), Decimal(denomination) if denomination else None)
        # Amounts are observations. A different MRP or selling price cannot create a second pack.
        check_key(packs, key, where, "pack identity", errors)

    for where, row in read_rows(directory, "aliases.csv", errors):
        product_id, alias = row["product_id"], row["alias"]
        if product_id not in products:
            errors.append(f"{where}: unknown product_id")
        if not alias:
            errors.append(f"{where}: empty alias")
        check_key(aliases, (product_id, normal(alias)), where, "alias", errors)
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    try:
        errors = validate(args.directory)
    except (csv.Error, UnicodeError) as exc:
        print(f"Invalid CSV encoding or quoting ({type(exc).__name__})", file=sys.stderr)
        return 1
    except OSError as exc:
        print(f"Could not read a catalogue file ({exc.strerror})", file=sys.stderr)
        return 1
    for error in errors:
        print(error, file=sys.stderr)
    if errors:
        print(f"Catalogue validation failed with {len(errors)} issue(s).", file=sys.stderr)
        return 1
    print("Catalogue CSV structure and relationships are valid.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
