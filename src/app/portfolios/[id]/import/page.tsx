import { Suspense } from "react";
import { ImportView } from "./import-view";

export default function ImportPage() {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Import</h2>
      <p className="text-muted text-sm">
        Upload a CSV: the Google Sheet &ldquo;Transactions&rdquo; or
        &ldquo;Tickers&rdquo; tab, or a KPort export; or a KPort .json backup.
        Everything goes into this portfolio. Dates must be YYYY-MM-DD. Nothing
        is saved until you confirm.
      </p>
      {/* useParams() is request data: Suspense lets the page shell prerender. */}
      <Suspense>
        <ImportView />
      </Suspense>
    </section>
  );
}
