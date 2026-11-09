import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { todayISO } from "@/lib/time";

const REPORTS = [
  ["Sales report", "Invoices and credits by customer, with cost, profit and GP%.", (t: string) => `/reports/sales?from=${t.slice(0, 8)}01&to=${t}`],
  ["Payment reconciliation", "Money taken per day by cash, EFTPOS, card and transfer, for the cash-up.", (t: string) => `/reports/payments?from=${t}&to=${t}`],
  ["Outstanding customer balances", "Who owes what, aged current / 31–60 / 61–90 / over 90 days.", () => "/reports/debtors"],
  ["Service due", "Vehicles due for a service, with Remind by SMS.", () => "/vehicles?due=1"],
] as const;

export default async function ReportsPage() {
  const { staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") {
    return <p className="rounded border border-line bg-panel p-6">Reports are for advisors and admins.</p>;
  }
  const today = todayISO();
  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">Reports</h1>
      <ul className="divide-y divide-line">
        {REPORTS.map(([title, about, href]) => (
          <li key={title} className="px-4 py-3">
            <Link href={href(today)} className="font-bold text-accent hover:underline">{title}</Link>
            <p className="text-sm text-muted">{about}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
