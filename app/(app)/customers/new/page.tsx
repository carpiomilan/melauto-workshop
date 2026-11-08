import { requireStaff } from "@/lib/staff";
import { CustomerForm } from "../customer-form";
import { createCustomer } from "../actions";

export default async function NewCustomerPage({ searchParams }: PageProps<"/customers/new">) {
  await requireStaff();
  const { name, return_to } = await searchParams;
  // Prefill from a search ("Jordan Smith" → first/last) so staff don't retype it.
  const words = (typeof name === "string" ? name : "").trim().split(/\s+/).filter(Boolean);
  const isPhone = words.length === 1 && /^[\d\s+()-]{8,}$/.test(words[0]);
  const returnTo = typeof return_to === "string" && return_to.startsWith("/") && !return_to.startsWith("//") ? return_to : undefined;

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">New customer</h1>
      <CustomerForm
        key={`${name ?? ""}|${returnTo ?? ""}`}
        action={createCustomer}
        returnTo={returnTo}
        submitLabel={returnTo ? "Add customer and go back" : "Add customer"}
        values={{
          customer_type: "individual",
          first_name: isPhone ? "" : (words[0] ?? ""),
          last_name: isPhone ? "" : words.slice(1).join(" "),
          company_name: "", mobile: isPhone ? words[0] : "", phone: "", email: "", address1: "", suburb: "",
          state: "VIC", postcode: "", preferred_contact: "sms", cash_or_account: "cash", abn: "", notes: "",
        }}
      />
    </section>
  );
}
