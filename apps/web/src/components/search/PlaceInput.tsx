"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Building2, Flag, MapPin, Plane, Search, X } from "lucide-react";
import { cn } from "@anywhen/ui";

export interface Place {
  type: "city" | "airport" | "country";
  code: string;
  label: string;
  sublabel: string;
}

const ICON = { city: Building2, airport: Plane, country: Flag } as const;

/** Champ de destination avec autocomplétion (réf. 01 : pilule blanche). Combobox ARIA, navigable au clavier. */
export function PlaceInput({
  value,
  onChange,
  label,
  placeholder,
  clearLabel,
  emptyLabel,
  trailing,
}: {
  value: Place | null;
  onChange: (p: Place | null) => void;
  label: string;
  placeholder: string;
  clearLabel: string;
  emptyLabel: string;
  trailing?: React.ReactNode;
}) {
  const listId = useId();
  const [text, setText] = useState(value?.label ?? "");
  const [items, setItems] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searched, setSearched] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = text.trim();
    if (value || q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/airports?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d: { items: Place[] }) => {
          setItems(d.items ?? []);
          setActive(0);
          setSearched(true);
          setOpen(true);
        })
        .catch(() => {});
    }, 160);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text, value]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (p: Place) => {
    onChange(p);
    setText(p.label);
    setOpen(false);
  };
  const showList = open && !value && text.trim().length >= 2;

  return (
    <div ref={boxRef} className="relative">
      <div className="flex h-14 items-center gap-3 rounded-pill bg-white pr-1.5 pl-5 text-ink">
        {value ? <MapPin className="size-5 shrink-0 text-moss-700" aria-hidden /> : <Search className="size-5 shrink-0 opacity-60" aria-hidden />}
        <input
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && items[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSearched(false);
            if (value) onChange(null);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (!showList || items.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % items.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a - 1 + items.length) % items.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              const p = items[active];
              if (p) pick(p);
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] font-medium placeholder:font-normal placeholder:text-ink/55 focus:outline-none"
        />
        {text && (
          <button
            type="button"
            aria-label={clearLabel}
            onClick={() => {
              setText("");
              setItems([]);
              onChange(null);
            }}
            className="grid size-9 shrink-0 place-items-center rounded-full text-ink/60 hover:bg-black/5"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
        {trailing}
      </div>

      <ul
        id={listId}
        role="listbox"
        aria-label={label}
        hidden={!showList}
        className="absolute inset-x-0 top-[calc(100%+8px)] z-30 max-h-[320px] overflow-y-auto rounded-lg border border-glass-border bg-bg-elevated/95 p-1.5 backdrop-blur-xl"
      >
        {items.map((p, i) => {
          const Icon = ICON[p.type];
          return (
            <li
              key={`${p.type}-${p.code}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              className={cn("flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5", i === active && "bg-white/10")}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/8 text-lime-400">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-[22px] font-medium">{p.label}</span>
                {p.sublabel && <span className="block truncate text-[13px] leading-[18px] text-text-muted">{p.sublabel}</span>}
              </span>
              <span className="shrink-0 text-[12px] tracking-wide text-text-muted tabular-nums">{p.code}</span>
            </li>
          );
        })}
        {searched && items.length === 0 && <li className="px-3 py-3 text-[14px] text-text-muted">{emptyLabel}</li>}
      </ul>
    </div>
  );
}
