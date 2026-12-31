"use client";

import { RETENTION_DAYS, type RetentionDays } from "@/lib/validation/upload-policy";

interface RetentionSelectorProps {
  value: RetentionDays;
  disabled: boolean;
  onChange: (days: RetentionDays) => void;
}

export function RetentionSelector({ value, disabled, onChange }: RetentionSelectorProps) {
  return (
    <fieldset disabled={disabled} className="mt-6">
      <legend className="font-medium">Delete the file after</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {RETENTION_DAYS.map((days) => (
          <label
            key={days}
            className="flex h-10 cursor-pointer items-center gap-2 rounded-button border border-border px-4 text-[15px] transition-colors hover:bg-background has-checked:border-accent"
          >
            <input
              type="radio"
              name="retentionDays"
              value={days}
              checked={value === days}
              onChange={() => onChange(days)}
              className="accent-accent"
            />
            {days === 1 ? "1 day" : `${days} days`}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
