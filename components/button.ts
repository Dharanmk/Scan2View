const base =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-button px-4 text-[15px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const variants = {
  primary: "bg-accent text-on-accent enabled:hover:bg-accent-hover [a&]:hover:bg-accent-hover",
  secondary: "border border-border bg-surface text-foreground hover:bg-background",
  danger: "bg-error text-surface",
} as const;

/** Shared by <button> and <Link>, which need the same look but not the same element. */
export function buttonClass(variant: keyof typeof variants = "primary"): string {
  return `${base} ${variants[variant]}`;
}
