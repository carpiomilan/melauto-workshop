import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { UUID } from "@/lib/format";
import { ProductForm } from "../product-form";
import { updateProduct } from "../actions";

export default async function ProductPage({ params, searchParams }: PageProps<"/products/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { saved } = await searchParams;
  const { supabase } = await requireStaff();
  const { data: p, error } = await supabase.from("products").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!p) notFound();
  const { count } = await supabase.from("invoice_lines").select("id", { count: "exact", head: true }).eq("product_id", id);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href="/products" className="text-accent hover:underline">← Products</Link>
        <span className="text-muted">/</span>
        <span className="font-bold">{p.item_code}</span>
        {!p.active && <span className="rounded bg-ink px-2 text-white">Inactive</span>}
        <span className="ml-auto text-muted">On {count ?? 0} job card or invoice line{count === 1 ? "" : "s"}</span>
      </div>
      <section className="overflow-hidden rounded border border-line bg-panel">
        <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">{p.item_code}{p.description ? ` — ${p.description}` : ""}</h1>
        <ProductForm
          key={p.updated_at}
          action={updateProduct.bind(null, id)}
          updatedAt={p.updated_at}
          saved={saved === "1"}
          submitLabel="Save"
          values={{
            item_code: p.item_code, description: p.description ?? "", brand: p.brand ?? "", product_type: p.product_type,
            retail_price: p.retail_price === null ? "" : Number(p.retail_price).toFixed(2),
            cost: p.cost === null ? "" : String(Number(p.cost)),
            comment: p.comment ?? "", job_card_comment: p.job_card_comment ?? "",
            gst_free: p.gst_free, active: p.active,
          }}
        />
      </section>
    </div>
  );
}
