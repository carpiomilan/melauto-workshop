import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { ProductForm } from "../product-form";
import { createProduct } from "../actions";

export default async function NewProductPage() {
  await requireStaff();
  return (
    <div className="grid gap-4">
      <div className="text-sm"><Link href="/products" className="text-accent hover:underline">← Products</Link></div>
      <section className="overflow-hidden rounded border border-line bg-panel">
        <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">New product or labour item</h1>
        <ProductForm action={createProduct} submitLabel="Add product"
          values={{ item_code: "", description: "", brand: "", product_type: "part", retail_price: "", cost: "", comment: "", job_card_comment: "", gst_free: false, active: true }} />
      </section>
    </div>
  );
}
