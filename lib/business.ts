// Details printed on every tax invoice. An Australian tax invoice must show the seller's
// name and ABN. Fill in the nulls (ask the business); the print page warns while any are
// missing. Not secret, so they live in code.
export const BUSINESS = {
  name: "Mel Auto Care",
  abn: null as string | null, // e.g. "12 345 678 901"
  address: null as string | null, // street, suburb, state, postcode
  phone: null as string | null,
  email: null as string | null,
  website: "melautocare.com.au",
  paymentNote: null as string | null, // e.g. bank details for direct deposit, or terms
};
