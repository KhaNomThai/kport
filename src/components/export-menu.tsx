// Native <details>: keyboard-accessible dropdown with no client JavaScript.
// Each link downloads a file built on the server by /api/export.
const ITEMS: [type: string, label: string][] = [
  ["xlsx", "Excel (.xlsx)"],
  ["transactions-csv", "Transactions (.csv)"],
  ["holdings-csv", "Holdings (.csv)"],
  ["json", "Backup (.json)"],
];

export function ExportMenu({ portfolioId }: { portfolioId: string }) {
  return (
    <details className="relative">
      <summary className="border-border hover:bg-card cursor-pointer list-none rounded-md border px-3 py-1.5 text-sm [&::-webkit-details-marker]:hidden">
        Export
      </summary>
      <ul className="border-border bg-background absolute right-0 z-10 mt-1 flex w-48 flex-col rounded-md border py-1 text-sm shadow-lg">
        {ITEMS.map(([type, label]) => (
          <li key={type}>
            <a
              href={`/api/export?type=${type}&portfolio=${portfolioId}`}
              download
              className="hover:bg-card focus-visible:bg-card block px-3 py-1.5"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
