#!/usr/bin/env python3
"""Build a self-checking SQL import of the Workshop Software export.

Inputs (in exports/, gitignored):
  ws-ids-*.json            customers + vehicles with WS ids, open invoices with exact links
                           (read-only pull from the WS JSON API, see docs/export-profile.md)
  invoice-*.csv            invoice headers (all 5,332, incl. finalised history)
  invoiceItem-*.csv        invoice lines
  product-*.csv            products

Outputs (in exports/, gitignored, they contain customer data):
  import.sql               one transaction; refuses to run on a non-empty schema; checks row
                           counts and money totals to the cent before COMMIT
  import-review.csv        invoices whose customer or vehicle couldn't be linked with
                           certainty (left unlinked, never guessed)

Prints counts only, never customer details (AGENTS.md: no real customer data in AI prompts).
Money is carried verbatim (Decimal end to end). Nothing is recomputed.

Usage: python3 -I scripts/import-ws.py exports/ [branch]   (branch code, default truganina;
       one folder per branch, e.g. exports/north/ north)
Run:   docker exec -i <db container> psql -U postgres -d postgres -v ON_ERROR_STOP=1 < exports/import.sql

Branches (migration …20261110000000): everything goes into that branch, which must have no
customers or invoices yet; the other branches are never touched or counted.
"""
import csv
import json
import re
import sys
import uuid
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation
from pathlib import Path

STATES = {"NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"}
PRODUCT_TYPE = {"S": "part", "J": "labour", "W": "consumable", "X": "accessory", "T": "tyre", "A": "sublet"}
DOC_TYPE = {"I": "invoice", "Q": "quote", "C": "credit_note"}
CONTACT = {"EMAIL": "email", "SMS": "sms", "DOCUMENT": "document", "NONE": "none"}
stats = Counter()


# ---------- value helpers ----------------------------------------------------------

def q(v):
    """SQL literal."""
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, Decimal)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def text(v):
    v = ("" if v is None else str(v)).strip()
    return v or None


def dec(v, places=2, default=None):
    v = text(v)
    if v is None:
        return default
    try:
        return Decimal(v).quantize(Decimal(1).scaleb(-places))
    except InvalidOperation:
        stats["bad number"] += 1
        return default


def integer(v):
    d = dec(v, 0)
    return int(d) if d is not None and d >= 0 else None


def iso_date(v):
    v = text(v)
    if not v or v.startswith("0000"):
        return None
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", v)
    return f"{m[1]}-{m[2]}-{m[3]}" if m else None


def au_date(v):
    """CSV dates: ISO (YYYY-MM-DD...) or Australian DD/MM/YYYY."""
    if iso := iso_date(v):
        return iso
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})", text(v) or "")
    return f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}" if m else None


def build_date(v):
    """WS gives 'YYYY' or 'MM/YYYY'. Returns (year, first-of-month date or None)."""
    v = text(v) or ""
    if m := re.match(r"^(\d{1,2})/(\d{4})$", v):
        return int(m[2]), f"{m[2]}-{int(m[1]):02d}-01"
    if m := re.match(r"^(\d{4})$", v):
        return int(m[1]), None
    return None, None


def boolish(v):
    return (text(v) or "").lower() in {"true", "1", "yes", "y", "t"}


def state(v):
    v = (text(v) or "").upper()
    return v if v in STATES else None


def plate(v):
    return (text(v) or "").upper().replace(" ", "")


def name_key(v):
    return " ".join((text(v) or "").lower().split())


def rows_to_sql(table, cols, rows, batch=400):
    out = []
    for i in range(0, len(rows), batch):
        chunk = rows[i:i + batch]
        values = ",\n".join("(" + ", ".join(q(r[c]) for c in cols) + ")" for r in chunk)
        out.append(f"insert into public.{table} ({', '.join(cols)}) values\n{values};")
    return "\n".join(out)


def load_csv(folder, prefix):
    with open(next(folder.glob(prefix + "-*.csv")), newline="", encoding="utf-8-sig", errors="replace") as fh:
        return list(csv.DictReader(fh))


# ---------- build -------------------------------------------------------------------

def main():
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else "exports")
    branch = sys.argv[2] if len(sys.argv) > 2 else "truganina"
    if not re.fullmatch(r"[a-z0-9-]+", branch):
        sys.exit("Branch code: lowercase letters, digits and dashes (see public.locations.code).")
    api = json.load(open(sorted(folder.glob("ws-ids-*.json"))[-1]))
    inv_csv, item_csv, prod_csv = load_csv(folder, "invoice"), load_csv(folder, "invoiceItem"), load_csv(folder, "product")

    # Customers (from the API pull, with WS ids)
    customers, cust_uuid, cust_ids_by_name = [], {}, defaultdict(list)
    for c in api["customers"]:
        cid = str(uuid.uuid4())
        cust_uuid[c["id"]] = cid
        cust_ids_by_name[name_key(c.get("display_name"))].append(c["id"])
        first, last, company = text(c.get("first_name")), text(c.get("last_name")), text(c.get("company_name"))
        if not (first or last or company):
            first = text(c.get("display_name")) or "Unknown"
            stats["customer with no name parts (used display name)"] += 1
        disc = dec(c.get("discount_percent"))
        customers.append({
            "id": cid, "imported_id": c["id"],
            "customer_type": "company" if c.get("customer_type") == "C" else "individual",
            "first_name": first, "last_name": last, "company_name": company,
            "address1": text(c.get("address1")), "address2": text(c.get("address2")),
            "suburb": text(c.get("suburb")), "state": state(c.get("state")), "postcode": text(c.get("postcode")),
            "postal_address1": text(c.get("postal_address1")), "postal_address2": text(c.get("postal_address2")),
            "postal_suburb": text(c.get("postal_suburb")), "postal_state": state(c.get("postal_state")),
            "postal_postcode": text(c.get("postal_postcode")),
            "phone": text(c.get("phone")), "mobile": text(c.get("mobile")), "email": text(c.get("email")),
            "preferred_contact": CONTACT.get(text(c.get("preferred_contact_method")) or "", "email"),
            "cash_or_account": "account" if c.get("cash_or_account") == "A" else "cash",
            "payment_terms": text(c.get("default_payment_terms")), "abn": text(c.get("government_id")),
            "tax_free": boolish(c.get("tax_free")),
            "price_level": int(c["price_type"]) if str(c.get("price_type")) in {"1", "2", "3", "4"} else 1,
            "discount_percent": disc if disc is not None and 0 <= disc <= 100 else None,
            "source": text(c.get("customer_source")), "notes": text(c.get("note")),
            "archived": boolish(c.get("deleted")),
            "xero_sync_status": text(c.get("xero_sync_status")),
        })

    # Vehicles (API), merged on VIN: the most recently seen record wins; older regos -> history
    by_vin = defaultdict(list)
    for v in api["vehicles"]:
        vin = (text(v.get("vin")) or "").upper()
        by_vin[vin or ("novin:" + v["id"])].append(v)
    vehicles, rego_history, veh_uuid, veh_owner_ws = [], [], {}, {}
    for key, group in by_vin.items():
        group.sort(key=lambda v: (iso_date(v.get("last_in_date")) or "", integer(v.get("odometer")) or 0), reverse=True)
        keep = group[0]
        vid = str(uuid.uuid4())
        owners = {g["customer_id"] for g in group}
        for g in group:
            veh_uuid[g["id"]] = vid
        veh_owner_ws[vid] = owners
        if len(group) > 1:
            stats["vehicles merged away (duplicate VIN)"] += len(group) - 1
        rego = plate(keep.get("plate_number"))
        extra_note = None
        if len(rego) > 10:  # not a real plate; keep it in the notes rather than lose it
            stats["rego longer than 10 chars (kept in notes)"] += 1
            extra_note, rego = f"WS plate field: {text(keep.get('plate_number'))}", ""
        for old in group[1:]:
            old_rego = plate(old.get("plate_number"))
            if old_rego and old_rego != rego and len(old_rego) <= 10:
                rego_history.append({"id": str(uuid.uuid4()), "vehicle_id": vid, "rego": old_rego,
                                     "rego_state": state(old.get("plate_state"))})
        year, built = build_date(keep.get("build_date"))
        litres = dec(keep.get("litres"), 1)
        vehicles.append({
            "id": vid, "imported_id": keep["id"], "customer_id": cust_uuid.get(keep.get("customer_id")),
            "vin": key if not key.startswith("novin:") else None,
            "rego": rego or None, "rego_state": state(keep.get("plate_state")),
            "make": text(keep.get("make")), "model": text(keep.get("model")),
            "model_code": text(keep.get("model_code")), "series": text(keep.get("model_series")),
            "year": year if year and 1900 <= year <= 2100 else None, "build_date": built,
            "body_type": text(keep.get("body_type")), "colour": text(keep.get("color")),
            "transmission": None if text(keep.get("transmission")) == "Not Applicable" else text(keep.get("transmission")),
            "drive_type": text(keep.get("drive_type")), "fuel_type": text(keep.get("fuel_type")),
            "cylinders": (integer(keep.get("cylinders")) or None), "litres": litres if litres is not None and litres < 1000 else None,
            "engine_number": text(keep.get("engine_number")), "engine_code": text(keep.get("engine_code")),
            "odometer": integer(keep.get("odometer")),
            "last_in_date": iso_date(keep.get("last_in_date")), "last_service": iso_date(keep.get("last_service")),
            "next_service": iso_date(keep.get("next_service")), "service_interval": integer(keep.get("service_interval")),
            "next_service_km": integer(keep.get("next_service_hours")),
            "rego_renewal_date": iso_date(keep.get("plate_renewal_date")),
            "radio_pin": text(keep.get("radio_pin")), "key_code": text(keep.get("key_code")),
            "tyre_size": text(keep.get("tyre_size")), "fleet_code": text(keep.get("fleet_code")),
            "notes": "\n".join(x for x in (text(keep.get("note")), extra_note) if x) or None,
        })
    vehicles_by_plate = defaultdict(set)  # plate -> our vehicle uuids (after merge)
    for v in api["vehicles"]:
        if p := plate(v.get("plate_number")):
            vehicles_by_plate[p].add(veh_uuid[v["id"]])

    # Products (CSV), first row per item code wins
    products, prod_uuid = [], {}
    for p in prod_csv:
        code = text(p.get("item_code"))
        if not code or code in prod_uuid:
            stats["product rows skipped (blank or duplicate item code)"] += 1
            continue
        pid = str(uuid.uuid4())
        prod_uuid[code] = (pid, PRODUCT_TYPE.get(text(p.get("product_type")) or "", "part"))
        products.append({
            "id": pid, "item_code": code, "description": text(p.get("description")),
            "description2": text(p.get("description2")), "brand": text(p.get("brand")),
            "product_type": PRODUCT_TYPE.get(text(p.get("product_type")) or "", "part"),
            "retail_price": dec(p.get("retail_price")), "price2": dec(p.get("price2")),
            "price3": dec(p.get("price3")), "price4": dec(p.get("price4")),
            "cost": dec(p.get("cost"), 4), "gst_free": boolish(p.get("gst_free")),
            "qty_on_hand": dec(p.get("quantity_on_hand")), "active": not boolish(p.get("inactive")),
            # Default line comments (e.g. the SERVICE checklist); copied onto lines when picked.
            "comment": text(p.get("comment")), "job_card_comment": text(p.get("job_card_comment")),
        })

    # Invoices (CSV) with links. Exact links come from the API pull (open invoices) and from
    # the targeted per-vehicle/customer history lookup (ws-review-links-*.json), keyed on job card.
    api_open = {str(i["job_card_number"]): i for i in api["invoices"]}
    for f in sorted(folder.glob("ws-review-links-*.json")):
        for jc, found in json.load(open(f))["links"].items():
            if len(found) == 1 and jc not in api_open:
                api_open[jc] = found[0]
                stats["exact links from history lookup"] += 1
    invoices, review, finalise, inv_uuid_by_jc, seen_jc = [], [], [], {}, Counter()
    exp = Counter()
    for r in inv_csv:
        jc = text(r.get("job_card_number")) or ""
        seen_jc[jc] += 1
        iid = str(uuid.uuid4())
        inv_uuid_by_jc.setdefault(jc, iid)
        cust_id = veh_id = None
        problems = []
        if jc in api_open and seen_jc[jc] == 1:
            o = api_open[jc]
            cust_id = cust_uuid.get(o.get("customer_id"))
            veh_id = veh_uuid.get(o.get("vehicle_id")) if o.get("vehicle_id") else None
            stats["invoice linked exactly from WS ids"] += 1
        else:
            name_ids = cust_ids_by_name.get(name_key(r.get("display_name")), [])
            p = plate(r.get("plate_number"))
            if p:
                cands = vehicles_by_plate.get(p, set())
                if len(cands) == 1:
                    veh_id = next(iter(cands))
                elif not cands:
                    problems.append("rego not found")
                else:
                    narrowed = [c for c in cands if veh_owner_ws[c] & set(name_ids)]
                    if len(narrowed) == 1:
                        veh_id = narrowed[0]
                    else:
                        problems.append(f"rego matches {len(cands)} vehicles")
            if len(name_ids) == 1:
                cust_id = cust_uuid[name_ids[0]]
            elif veh_id and len(veh_owner_ws[veh_id] & set(name_ids)) == 1:
                cust_id = cust_uuid[next(iter(veh_owner_ws[veh_id] & set(name_ids)))]
            elif not name_ids:
                problems.append("customer name not found")
            else:
                problems.append(f"customer name matches {len(name_ids)} customers")
        stats["invoice: vehicle linked" if veh_id else ("invoice: no rego (counter sale)" if not plate(r.get("plate_number")) else "invoice: vehicle unresolved")] += 1
        stats["invoice: customer linked" if cust_id else "invoice: customer unresolved"] += 1
        if problems:
            review.append({"job_card_number": jc, "invoice_number": text(r.get("invoice_number")) or "",
                           "date": au_date(r.get("post_date")) or "", "customer_name": text(r.get("display_name")) or "",
                           "rego": text(r.get("plate_number")) or "", "problem": "; ".join(problems)})
        number = text(r.get("invoice_number"))
        status = text(r.get("invoice_status"))
        closed = bool(number) and status in {"C", "P"}
        row = {
            "id": iid, "imported_id": f"ws-jc:{jc}" + (f"-dup{seen_jc[jc]}" if seen_jc[jc] > 1 else ""),
            "doc_type": DOC_TYPE.get(text(r.get("invoice_type")) or "", "invoice"),
            "invoice_number": number, "job_card_number": jc or None,
            "customer_id": cust_id, "vehicle_id": veh_id,
            "job_status": "finalised" if closed else "booked",
            "post_date": au_date(r.get("post_date")), "odometer": integer(r.get("odometer")),
            "description": text(r.get("description")), "notes": text(r.get("note")),
            "job_card_notes": text(r.get("job_card_note")), "customer_order_number": text(r.get("customer_order_number")),
            "follow_up_date": au_date(r.get("follow_up_date")),
            "price_includes_tax": boolish(r.get("price_includes_tax")),
            "subtotal": dec(r.get("subtotal"), default=Decimal("0.00")), "gst": dec(r.get("gst"), default=Decimal("0.00")),
            "rounding": dec(r.get("rounding"), default=Decimal("0.00")), "total": dec(r.get("total"), default=Decimal("0.00")),
            "balance_due": dec(r.get("balance_due"), default=Decimal("0.00")),
            "discount_total": dec(r.get("discount_total"), default=Decimal("0.00")),
        }
        invoices.append(row)
        if closed:
            finalise.append(iid)
        for k in ("subtotal", "gst", "total", "balance_due", "discount_total"):
            exp[k] += row[k]
        stats[f"invoice status {status} ({'finalised' if closed else 'open'})"] += 1

    # Lines (CSV), attached by job card number, numbered in file order per invoice
    lines, line_no = [], Counter()
    for r in item_csv:
        jc = text(r.get("job_card_number")) or ""
        iid = inv_uuid_by_jc.get(jc)
        if not iid:
            stats["line skipped (no matching invoice)"] += 1
            continue
        line_no[iid] += 1
        code = text(r.get("item_code"))
        pid, ptype = prod_uuid.get(code, (None, None))
        row = {
            "id": str(uuid.uuid4()), "invoice_id": iid, "line_no": line_no[iid], "product_id": pid,
            "line_type": PRODUCT_TYPE.get(text(r.get("product_type")) or "", ptype),
            "item_code": code, "description": text(r.get("description")),
            "quantity": dec(r.get("quantity"), default=Decimal("0.00")),
            "unit_price": dec(r.get("unit_price"), default=Decimal("0.00")), "unit_gst": None,
            "line_amount": dec(r.get("amount"), default=Decimal("0.00")),
            "line_subtotal": dec(r.get("subtotal")), "line_gst": dec(r.get("gst")),
            "unit_cost": dec(r.get("unit_cost"), 4),
            "comment": text(r.get("note")), "job_card_comment": text(r.get("job_card_note")),
        }
        lines.append(row)
        exp["line_amount"] += row["line_amount"]

    # ---------- write SQL ----------
    sql = ["-- Generated by scripts/import-ws.py. Contains customer data: keep in exports/ (gitignored).",
           "begin;",
           # Every row below defaults to this branch (private.current_location() reads app.location).
           f"select set_config('app.location', (select id::text from public.locations where code = {q(branch)}), true);",
           "do $$ begin if private.current_location() is null then raise exception 'Unknown branch'; end if; "
           "if exists (select 1 from public.customers where location_id = private.current_location()) "
           "or exists (select 1 from public.invoices where location_id = private.current_location()) then "
           "raise exception 'Import expects an empty branch: customers or invoices already exist there'; end if; end $$;"]
    sql.append(rows_to_sql("customers", list(customers[0].keys()), customers))
    sql.append(rows_to_sql("vehicles", list(vehicles[0].keys()), vehicles))
    if rego_history:
        sql.append(rows_to_sql("vehicle_rego_history", list(rego_history[0].keys()), rego_history))
    sql.append(rows_to_sql("products", list(products[0].keys()), products))
    sql.append(rows_to_sql("invoices", list(invoices[0].keys()), invoices))
    sql.append(rows_to_sql("invoice_lines", list(lines[0].keys()), lines))
    # Finalise after the lines exist (the guard rejects lines on finalised invoices).
    for i in range(0, len(finalise), 1000):
        ids = ",".join(q(x) for x in finalise[i:i + 1000])
        sql.append("update public.invoices set finalised_at = (post_date + time '17:00') at time zone 'Australia/Melbourne' "
                   f"where id in ({ids});")
    # WS notes are rich-text HTML; store them as plain text (migration …150823_html_notes_to_text).
    sql.append("update public.invoices set notes = private.html_to_text(notes), "
               "job_card_notes = private.html_to_text(job_card_notes) "
               "where location_id = private.current_location() and (notes ~ '[<&]' or job_card_notes ~ '[<&]');")
    checks = {
        "select count(*) from public.customers where location_id = private.current_location()": len(customers),
        "select count(*) from public.vehicles where location_id = private.current_location()": len(vehicles),
        "select count(*) from public.products where location_id = private.current_location()": len(products),
        "select count(*) from public.invoices where location_id = private.current_location()": len(invoices),
        "select count(*) from public.invoices where location_id = private.current_location() and finalised_at is not null": len(finalise),
        "select count(*) from public.invoice_lines where invoice_id in (select id from public.invoices where location_id = private.current_location())": len(lines),
        "select coalesce(sum(subtotal), 0) from public.invoices where location_id = private.current_location()": exp["subtotal"],
        "select coalesce(sum(gst), 0) from public.invoices where location_id = private.current_location()": exp["gst"],
        "select coalesce(sum(total), 0) from public.invoices where location_id = private.current_location()": exp["total"],
        "select coalesce(sum(balance_due), 0) from public.invoices where location_id = private.current_location()": exp["balance_due"],
        "select coalesce(sum(discount_total), 0) from public.invoices where location_id = private.current_location()": exp["discount_total"],
        "select coalesce(sum(line_amount), 0) from public.invoice_lines where invoice_id in (select id from public.invoices where location_id = private.current_location())": exp["line_amount"],
    }
    body = "\n".join(
        f"  if ({k}) is distinct from {q(v)}::numeric then raise exception 'Check failed: % = %, expected {v}', {q(k)}, ({k}); end if;"
        for k, v in checks.items())
    sql.append("do $$ begin\n" + body + "\nend $$;")
    sql.append("commit;")
    (folder / "import.sql").write_text("\n".join(sql) + "\n")

    with open(folder / "import-review.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["job_card_number", "invoice_number", "date", "customer_name", "rego", "problem"])
        w.writeheader()
        w.writerows(review)

    # ---------- summary (counts only) ----------
    print(f"customers {len(customers)}  vehicles {len(vehicles)} (from {len(api['vehicles'])})  rego history {len(rego_history)}")
    print(f"products {len(products)}  invoices {len(invoices)} ({len(finalise)} finalised)  lines {len(lines)}")
    print(f"expected totals: subtotal {exp['subtotal']}  gst {exp['gst']}  total {exp['total']}  "
          f"balance_due {exp['balance_due']}  discount {exp['discount_total']}  line_amount {exp['line_amount']}")
    print(f"review list: {len(review)} invoices -> {folder / 'import-review.csv'}")
    for k, v in sorted(stats.items()):
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
