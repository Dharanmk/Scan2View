import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function ViewerToolbar({ children }: { children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label="Viewer controls"
      className="flex flex-wrap items-center justify-center gap-2 border-b border-border p-2 sm:p-3"
    >
      {children}
    </div>
  );
}

interface ToolButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Set for buttons that switch something on and off. */
  isPressed?: boolean;
  /** Shows the label next to the icon when there is room. */
  hasVisibleLabel?: boolean;
}

export function ToolButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  isPressed,
  hasVisibleLabel = false,
}: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isPressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-2 rounded-button border border-border bg-surface px-2.5 text-[15px] transition-colors enabled:hover:bg-background disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-accent aria-pressed:text-accent"
    >
      <Icon aria-hidden="true" className="size-4" />
      {hasVisibleLabel && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
}
