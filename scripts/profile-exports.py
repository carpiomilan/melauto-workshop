#!/usr/bin/env python3
"""Profile the Workshop Software CSV exports WITHOUT printing any real values.

Prints only aggregates per column: how full it is, how many distinct values, what the
values look like (date / number / email / phone / text), date ranges and number totals.
Never prints names, phones, emails, addresses or free text, so the output is safe to
share with an AI assistant (AGENTS.md: no real customer data in AI prompts).

Usage: python3 -I scripts/profile-exports.py exports/
"""
import csv
import re
import sys
from datetime import datetime
from pathlib import Path

DATE_FORMATS = ("%d/%m/%Y", "%Y-%m-%d", "%d/%m/%Y %H:%M", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S", "%m/%Y")
NUMBER = re.compile(r"^-?\d+(\.\d+)?$")
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE = re.compile(r"^[\d\s()+-]{8,}$")
MEASURE = re.compile(r"total|amount|price|cost|gst|tax|qty|quantity|odometer|balance|discount|rate|hours|rounding|deposit|freight|limit|interval|cylinders|litres", re.I)
BOOLS = {"0", "1", "true", "false", "yes", "no", "y", "n", "t", "f"}


def as_date(v):
    for f in DATE_FORMATS:
        try:
            return datetime.strptime(v, f)
        except ValueError:
            pass
    return None


def kind(values):
    """Most common shape of the non-empty values, as a word. Never a value."""
    sample = values[:500]
    if not sample:
        return "empty"
    tests = {
        "date": lambda v: as_date(v) is not None,
        "number": lambda v: bool(NUMBER.match(v)),
        "email": lambda v: bool(EMAIL.match(v)),
        "phone": lambda v: bool(PHONE.match(v)) and not NUMBER.match(v.replace(" ", "")) or bool(re.match(r"^0\d{8,9}$", v.replace(" ", ""))),
        "yes/no": lambda v: v.lower() in BOOLS,
    }
    for name in ("yes/no", "date", "email", "phone", "number"):
        hits = sum(1 for v in sample if tests[name](v))
        if hits >= 0.9 * len(sample):
            return name
    return "text"


def profile(path):
    with open(path, newline="", encoding="utf-8-sig", errors="replace") as fh:
        reader = csv.reader(fh)
        header = next(reader)
        rows = list(reader)
    bad = sum(1 for r in rows if len(r) != len(header))
    print(f"\n=== {path.name}: {len(rows)} rows, {len(header)} columns" + (f", {bad} rows with a different column count" if bad else ""))
    for i, col in enumerate(header):
        vals = [r[i].strip() for r in rows if i < len(r) and r[i].strip() != ""]
        filled = 100 * len(vals) / len(rows) if rows else 0
        k = kind(vals)
        extra = ""
        if k == "date":
            ds = [d for d in (as_date(v) for v in vals) if d]
            if ds:
                extra = f"  {min(ds):%Y-%m-%d} .. {max(ds):%Y-%m-%d}"
        elif k == "number" and MEASURE.search(col):
            # Only for money/quantity columns: digits-only phones and ABNs also look like
            # numbers, and their min/max would be a real person's details.
            nums = [float(v) for v in vals if NUMBER.match(v)]
            if nums:
                extra = f"  min {min(nums):g}  max {max(nums):g}  sum {sum(nums):,.2f}"
        elif k == "yes/no":
            extra = "  " + ", ".join(f"{v}:{vals.count(v)}" for v in sorted(set(vals)) if v.lower() in BOOLS)
        print(f"  {col[:38]:<38} {filled:5.1f}% full  {len(set(vals)):>6} distinct  {k}{extra}")


def main():
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else "exports")
    files = sorted(folder.glob("*.csv"))
    if not files:
        sys.exit(f"No CSV files in {folder}")
    for f in files:
        profile(f)


if __name__ == "__main__":
    main()
