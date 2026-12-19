"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { readThemePref, saveThemePref, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: "system", label: "Match device", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

/** Appearance choices for the account menu. */
export function ThemeMenuItems() {
  const [pref, setPref] = useState<ThemePref>("system");
  useEffect(() => setPref(readThemePref()), []);

  return (
    <>
      <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.18em] text-muted font-normal">
        Appearance
      </DropdownMenuLabel>
      {OPTIONS.map(({ value, label, Icon }) => (
        <DropdownMenuCheckboxItem
          key={value}
          checked={pref === value}
          onCheckedChange={() => {
            saveThemePref(value);
            setPref(value);
          }}
          onSelect={(e) => e.preventDefault()}
        >
          <span className="flex items-center gap-2">
            <Icon className="h-3.5 w-3.5 text-muted" />
            {label}
          </span>
        </DropdownMenuCheckboxItem>
      ))}
    </>
  );
}
