import { PageSkeleton } from "./page-skeleton";

// Loading boundary for every page under the signed-in layout: a click shows this
// immediately and the page's data streams in, instead of the click "doing nothing"
// until the server has finished.
export default function Loading() {
  return <PageSkeleton />;
}
