export type Theme = "light" | "dark";

/** Holds an explicit choice. When absent, CSS follows the system preference. */
export const THEME_COOKIE = "theme";

export function parseTheme(value: string | undefined): Theme | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}
