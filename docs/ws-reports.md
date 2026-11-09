# Workshop Software reports vs this app

Read from WS (Analytics → Business Reports, Statements, Actions → Export) on 2026-11-10,
read-only: report names and filter options only, nothing run or sent. 41 reports in 7 groups,
plus statements and the CSV/QuickBooks exports.

**Status:** ✅ built · ≈ covered by a screen but not as a printable report · ❌ not built ·
— not needed (feature not used, or Xero does it)

## Sales reports
| WS report | Here | Notes |
|---|---|---|
| Sales Report (order by customer/date/rego/type; invoice/credit; cash/account; summary) | ✅ `/reports/sales` | Same totals as WS to the cent. Missing filters: order by, cash/account, summary-only |
| Sales Breakup | ❌ | By line type (labour / parts / consumables…). Easy: every line has a type |
| Item Sales (by item, brand, group) | ❌ | Product sales and quantities. Easy |
| Payment Reconciliation | ✅ `/reports/payments` | Per day × method, then every payment by method; deposits and refunds included |

## Customer reports
| WS report | Here | Notes |
|---|---|---|
| Customer Balances / Outstanding Customer Balances | ✅ `/reports/debtors` | Aged current / 31–60 / 61–90 / 90+ by invoice date; matched live (4 customers, $2,095.00) |
| Customer Listing | ≈ `/customers` | No printable/CSV version |
| Customer Sales | ≈ customer page | Per-customer sales over a date range |
| Customer Open Deposits | ❌ | Deposits exist on job cards; easy to list |
| Customer Sources | ❌ | `customers.source` was imported |
| Biller Balances | ❌ | Third-party billers (e.g. fleet/insurer). Ask if used |

## Workshop reports
| WS report | Here | Notes |
|---|---|---|
| Work In Progress | ≈ Transaction Centre → Open Jobs | |
| Service Due | ✅ `/vehicles?due=1` | Plus Remind by SMS |
| Rego Renewal Due | ❌ | `vehicles.rego_renewal_date` was imported |
| Vehicle Listing | ≈ `/vehicles` | No printable/CSV version |
| Quote Report | ≈ Transaction Centre → Quotes | |
| Follow Up Report | ❌ | `invoices.follow_up_date` / comment were imported; no screen uses them |
| Bookings Report | ≈ Diary / Bookings tab | |
| Loan Car History | — | No loan cars here (ask if used) |

## Mechanic reports
Mechanic Performance, No Labour Times, Mechanics Clocked On, Mechanic Time Sheet, Mechanic
Barcode List: ❌ all. They need mechanic clock-on, which isn't built. (WS has 3 mechanics set up.)

## Stock and supplier reports
Stock Value, Stock Listing, Stocktake Variance, Stock Status; Stock Order Report, Purchases
Report, Item Purchases, Supplier Listing, Supplier Balances, Supplier Biller Balances: — not
built, because stock control and suppliers aren't used here (WS supplier invoices list is empty).

## Log reports
| WS report | Here | Notes |
|---|---|---|
| Invoice/Payment Status (sync status) | ≈ `/xero` | Once Xero is connected |
| Voided Invoice/Payment/Order Report | ❌ | Voids are stored with reason, who and when; easy |
| Transaction Log, Event Report | ❌ | Who changed what. Would need an audit log |
| Email Report, SMS Report | — | No email/SMS sending yet |
| Xero Deposit Cleanup | — | WS-specific |

## Statements
WS: pick customers with a balance, date range, "show paid", 30/60/90 statement; send by
email, print, or both. Here: ❌. Needs emailing (Resend) for the email part.

## Exports
WS Export page: Customers, Vehicles, Suppliers, Products, History (CSV, emailed). QuickBooks
Export. Here: ❌ no CSV downloads (the nightly encrypted backup is a full copy, not for Excel).

## Suggested order
1. ~~Outstanding customer balances + Payment reconciliation~~ done 2026-11-10
2. Sales breakup + Item sales
3. CSV exports (customers, vehicles, products, invoices)
4. Statements (with emailing)
5. Rego renewal due, Follow up report, Voided report, Customer open deposits
