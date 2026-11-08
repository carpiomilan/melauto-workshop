// Details printed on every tax invoice. An Australian tax invoice must show the seller's
// name and ABN. Fill in the nulls (ask the business); the print page warns while any are
// missing. Not secret, so they live in code.
export const BUSINESS = {
  name: "Mel Auto Care",
  abn: "88 219 383 752" as string | null,
  address: "14/20 Prosperity Street, Truganina VIC 3029" as string | null,
  phone: "0403 590 048" as string | null,
  email: "milan@melautocare.com.au" as string | null,
  website: "melautocare.com.au",
  paymentNote: null as string | null, // e.g. bank details for direct deposit, or terms
};
