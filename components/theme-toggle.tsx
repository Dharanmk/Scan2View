"use client";

import { Moon, Sun } from "lucide-react";
import { parseTheme, THEME_COOKIE, type Theme } from "@/lib/theme/theme";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function currentTheme(): Theme {
  return (
    parseTheme(document.documentElement.dataset.theme) ??
    (window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light")
  );
}

function toggleTheme() {
  const next: Theme = currentTheme() === "dark" ? "light" : "dark";
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.documentElement.dataset.theme = next;
  document.cookie = `${THEME_COOKIE}=${next}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secure}`;
}

/** Icons are switched in CSS because the server cannot know the system theme. */
export function ThemeToggle() {
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle color theme"
      title="Toggle color theme"
      className="inline-flex size-10 cursor-pointer items-center justify-center rounded-button border border-border bg-surface text-muted transition-colors hover:text-foreground"
    >
      <Moon aria-hidden="true" className="size-[18px] dark:hidden" />
      <Sun aria-hidden="true" className="hidden size-[18px] dark:block" />
    </button>
  );
}
