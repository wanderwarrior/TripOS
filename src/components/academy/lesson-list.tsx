"use client";

// Lesson checklist with progress kept on this device only.

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import type { AcademyModule } from "@/lib/academy";

const KEY = "tc-academy-done";

export function LessonList({ modules }: { modules: AcademyModule[] }) {
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
    } catch {
      /* storage off */
    }
  }, []);
  const toggle = (href: string) => {
    const next = done.includes(href) ? done.filter((d) => d !== href) : [...done, href];
    setDone(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const total = modules.reduce((n, m) => n + m.lessons.length, 0);
  return (
    <>
      <p className="mt-6 text-sm text-muted" aria-live="polite">
        {done.length} of {total} lessons done{done.length ? " (saved on this device)" : ""}
      </p>
      <div className="mt-6 space-y-6">
        {modules.map((m) => (
          <section key={m.id} className="rounded-2xl border border-line bg-paper p-6">
            <h2 className="font-display text-2xl text-ink">{m.title}</h2>
            <p className="mt-1 text-sm text-muted">{m.goal}</p>
            <ol className="mt-4 space-y-2">
              {m.lessons.map((l) => {
                const on = done.includes(l.href);
                return (
                  <li key={l.href} className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggle(l.href)}
                      aria-pressed={on}
                      aria-label={on ? `Mark "${l.title}" not done` : `Mark "${l.title}" done`}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${on ? "border-[var(--ok)] bg-[var(--ok)] text-white" : "border-line"}`}
                    >
                      {on ? <Check className="h-3 w-3" /> : null}
                    </button>
                    <Link href={l.href} className={`text-sm underline-offset-4 hover:underline ${on ? "text-muted line-through" : "text-ink"}`}>
                      {l.title}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
