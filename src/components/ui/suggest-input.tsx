"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type Suggestion = {
  key: string;
  label: string;
  /** Muted second line or trailing text ("Thailand", "Half day"). */
  sub?: string;
  icon?: React.ReactNode;
};

/**
 * A text field with a list of suggestions under it (an ARIA combobox). The
 * agent can always type anything: picking a suggestion is a shortcut, never
 * a requirement. Arrow keys move, Enter picks, Escape closes.
 *
 * With autoHighlight the best match is highlighted while typing, so Enter
 * picks "Pattaya" rather than keeping "Pattay". Escape (or ArrowUp off the
 * list) then Enter still keeps exactly what was typed.
 */
export function SuggestInput({
  value,
  onChange,
  suggest,
  onPick,
  onEnter,
  placeholder,
  id,
  autoFocus,
  className,
  inputClassName,
  "aria-label": ariaLabel,
  footer,
  autoHighlight = false,
}: {
  value: string;
  onChange: (text: string) => void;
  /** Suggestions for the current text (may be called with ""). */
  suggest: (text: string) => Suggestion[];
  onPick: (s: Suggestion) => void;
  /** Enter with no highlighted suggestion (e.g. add free text). */
  onEnter?: (text: string) => void;
  placeholder?: string;
  id?: string;
  autoFocus?: boolean;
  className?: string;
  inputClassName?: string;
  "aria-label"?: string;
  footer?: React.ReactNode;
  /** Highlight the first suggestion while typing, so Enter picks it. */
  autoHighlight?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const listId = React.useId();
  const items = React.useMemo(() => (open ? suggest(value) : []), [open, suggest, value]);

  React.useEffect(() => setActive(autoHighlight && value.trim() ? 0 : -1), [value, autoHighlight]);

  function pick(s: Suggestion) {
    onPick(s);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      if (open && active >= 0 && items[active]) {
        e.preventDefault();
        pick(items[active]);
      } else if (onEnter) {
        e.preventDefault();
        onEnter(value);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showList = open && (items.length > 0 || Boolean(footer));

  return (
    <div className={cn("relative", className)}>
      <Input
        id={id}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        className={inputClassName}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        // Opens on click or typing, not on focus: an autofocused field shouldn't
        // cover the page with a list before the agent does anything.
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-[10px] border border-line bg-paper p-1 shadow-soft"
          // Keep focus in the input so a click picks before blur closes the list.
          onMouseDown={(e) => e.preventDefault()}
        >
          {items.map((s, i) => (
            <div
              key={s.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(s)}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-sm",
                i === active ? "bg-gold-soft text-ink" : "text-ink"
              )}
            >
              {s.icon && <span className="shrink-0 text-gold-deep">{s.icon}</span>}
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              {s.sub && <span className="shrink-0 truncate text-xs text-muted">{s.sub}</span>}
            </div>
          ))}
          {footer}
        </div>
      )}
    </div>
  );
}
