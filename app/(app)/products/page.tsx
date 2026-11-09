import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { money } from "@/lib/format";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";

const TYPES = [
  ["all", "All"],
  ["labour", "Labour"],
  ["part", "Parts"],
  ["consumable", "Consumables"],
  ["tyre", "Tyres"],
  ["sublet", "Sublet"],
  ["inactive", "Inactive"],
] as const;

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const { supabase } = await requireStaff();
  const { q: rawQ, type: rawType } = await searchParams;
  const q = typeof rawQ === "string" ? rawQ.replace(/[^\p{L}\p{N}\-._ ]/gu, " ").trim().slice(0, 40) : "";
  const type = TYPES.some(([k]) => k === rawType) ? String(rawType) : "all";

  let query = supabase
    .from("products")
    .select("id, item_code, description, product_type, brand, retail_price, gst_free, active")
    .eq("active", type !== "inactive")
    .order("item_code")
    .limit(200);

  if (type !== "all" && type !== "inactive") query = query.eq("product_type", type);
  if (q) query = query.or(`item_code.ilike.%${q}%,description.ilike.%${q}%`);

  const { data: products, error } = await query;
  if (error) throw error;

  const btn = "border border-line px-3 py-1";
  const tabHref = (t: string) => `/products${t === "all" && !q ? "" : `?${new URLSearchParams({ ...(t !== "all" ? { type: t } : {}), ...(q ? { q } : {}) })}`}`;

  return (
    <section className={panel}>
      <div className={`${head} flex flex-wrap items-center gap-3`}>
        <h1 className="text-lg">Products &amp; Labour</h1>
        <Link href="/products/new" className="rounded bg-accent px-3 py-1 text-sm font-bold text-white hover:bg-accent-dark">+ New</Link>
        <form className="flex min-w-0 gap-1 text-sm font-normal">
          {type !== "all" && <input type="hidden" name="type" value={type} />}
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Filter code or description…"
            aria-label="Filter products"
            className="w-56 min-w-0 rounded border border-line bg-panel px-2.5 py-1"
          />
          <button className="rounded border border-line bg-btn px-2.5 py-1 hover:bg-btn-active">Find</button>
          {q && (
            <Link href={type === "all" ? "/products" : `/products?type=${type}`} className="self-center px-2 text-accent hover:underline">
              Clear
            </Link>
          )}
        </form>
        <div className="ml-auto flex flex-wrap text-sm font-normal" role="group" aria-label="Product type">
          {TYPES.map(([key, label], i) => (
            <Link
              key={key}
              href={tabHref(key)}
              aria-current={type === key ? "page" : undefined}
              className={`${btn} ${i > 0 ? "border-l-0" : "rounded-l"} ${i === TYPES.length - 1 ? "rounded-r" : ""} ${
                type === key ? "bg-btn-active font-bold" : "bg-btn hover:bg-btn-active"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
      {products.length === 0 ? (
        <p className="p-4 text-sm text-muted">No matching products.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2">Code</th>
                <th className="px-4 py-2">Description</th>
                <th className="px-4 py-2">Type</th>
                <th className="px-4 py-2">Brand</th>
                <th className="px-4 py-2 text-right">Retail (inc GST)</th>
                <th className="px-4 py-2">Tax</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                  <td className="whitespace-nowrap px-4 py-2 font-bold"><Link href={`/products/${p.id}`} className="text-accent hover:underline">{p.item_code}</Link></td>
                  <td className="px-4 py-2">{p.description || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2 capitalize">{p.product_type}</td>
                  <td className="px-4 py-2 text-muted">{p.brand || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">{p.retail_price !== null ? money(p.retail_price) : "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-muted">{p.gst_free ? "GST-free" : "GST"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
