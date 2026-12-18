"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { fmt, fmtPct, tone } from "@/lib/format";
import type { SearchResult } from "@/lib/prices/finnhub";

type Hit = SearchResult & { price?: number; prevClose?: number };

interface Props {
  /** Controlled mode (inside a form): the input's text and its form name. */
  value?: string;
  onValueChange?: (v: string) => void;
  name?: string;
  required?: boolean;
  /** Default: open the quote page. */
  onPick?: (symbol: string) => void;
  placeholder?: string;
  className?: string;
}

const DEBOUNCE_MS = 300;

/**
 * Search box with a dropdown of US stocks/ETFs (an ARIA combobox: arrows move,
 * Enter picks, Esc closes). Results come from /api/search, never Finnhub
 * directly, so the API key stays on the server.
 */
export function SymbolSearch({
  value,
  onValueChange,
  name,
  required,
  onPick,
  placeholder = "Search stocks & ETFs",
  className = "",
}: Props) {
  const router = useRouter();
  const listId = useId();
  const [own, setOwn] = useState("");
  const text = value ?? own;
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Set when the text came from a pick (or was prefilled), so it doesn't
  // search until the user types.
  const [picked, setPicked] = useState(() => Boolean(value));

  useEffect(() => {
    const q = text.trim();
    if (!q || picked) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        const body = (await res.json()) as { results?: Hit[] };
        setHits(body.results ?? []);
        setActive(0);
        setOpen(true);
      } catch {
        // Aborted by the next keystroke, or offline: keep the old list.
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text, picked]);

  const setText = (v: string) => {
    setPicked(false);
    if (onValueChange) onValueChange(v);
    else setOwn(v);
  };

  const pick = (h: Hit) => {
    setPicked(true);
    setOpen(false);
    if (onPick) {
      onValueChange?.(h.symbol);
      onPick(h.symbol);
    } else {
      setOwn("");
      router.push(`/quote/${encodeURIComponent(h.symbol)}`);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || hits.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a + step + hits.length) % hits.length);
    } else if (e.key === "Enter") {
      // Inside a form, Enter would submit it instead of picking.
      e.preventDefault();
      const hit = hits[active];
      if (hit) pick(hit);
    } else if (e.key === "Escape") {
      e.preventDefault(); // don't close the surrounding <dialog>
      setOpen(false);
    }
  };

  const showList = open && text.trim() !== "";

  return (
    <div className={`relative ${className}`}>
      <input
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && hits[active] ? `${listId}-${active}` : undefined
        }
        aria-label={placeholder}
        name={name}
        required={required}
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => hits.length > 0 && !picked && setOpen(true)}
        onBlur={() => setOpen(false)}
        className="border-border bg-card w-full rounded-md border px-3 py-2"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="border-border bg-background absolute right-0 z-20 mt-1 max-h-96 w-full min-w-80 overflow-auto rounded-md border py-1 text-sm shadow-lg"
        >
          {hits.length === 0 && (
            <li className="text-muted px-3 py-2">No US stocks or ETFs found</li>
          )}
          {hits.map((h, i) => {
            const change =
              h.price && h.prevClose ? h.price / h.prevClose - 1 : null;
            return (
              <li
                key={h.symbol}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // mousedown, not click: click comes after the input's blur closed the list.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(h);
                }}
                onMouseEnter={() => setActive(i)}
                className="aria-selected:bg-card flex cursor-pointer items-center gap-3 px-3 py-2"
              >
                <span className="w-16 shrink-0 font-semibold">{h.symbol}</span>
                <span className="text-muted min-w-0 flex-1 truncate">
                  {h.name}
                  {h.assetType === "ETF" && " · ETF"}
                </span>
                {h.price !== undefined && (
                  <span className="shrink-0 text-right tabular-nums">
                    ${fmt(h.price, 2)}
                    {change !== null && (
                      <span className={`ml-2 ${tone(change)}`}>
                        {fmtPct(change)}
                      </span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
