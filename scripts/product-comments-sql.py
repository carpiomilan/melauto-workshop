"""One-off for a database imported before products had comment columns (live, 2026-11-07
import): writes exports/product-comments.sql, which sets each product's default comments
from the WS product export. Prints counts only. Fresh imports get them from import-ws.py.

Run: python3 scripts/product-comments-sql.py exports/
"""
import csv, sys
from pathlib import Path

folder = Path(sys.argv[1])
src = next(folder.glob("product-0-*.csv"))
q = lambda v: "null" if not (v or "").strip() else "'" + v.strip().replace("'", "''") + "'"
rows = [r for r in csv.DictReader(src.open(encoding="utf-8-sig"))
        if (r.get("comment") or "").strip() or (r.get("job_card_comment") or "").strip()]
sql = ["begin;"]
for r in rows:
    sql.append(f"update public.products set comment = {q(r.get('comment'))}, job_card_comment = {q(r.get('job_card_comment'))} "
               f"where item_code = {q(r.get('item_code'))} and location_id = (select id from public.locations where code = 'truganina');")
sql.append(f"do $$ begin if (select count(*) from public.products where comment is not null or job_card_comment is not null) <> {len(rows)} "
           "then raise exception 'product comment count mismatch'; end if; end $$;")  # ponytail: counts all branches; fine while only Truganina has comments
sql.append("commit;")
(folder / "product-comments.sql").write_text("\n".join(sql) + "\n")
print(f"{len(rows)} products with comments -> {folder / 'product-comments.sql'}")
