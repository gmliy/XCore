interface ToggleSwitchProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name for the switch (the visible label lives beside it). */
  label: string;
}

/**
 * Apple-style capsule toggle: #D1D1D6 when off, pure black when on,
 * with a white knob carrying a feather-light shadow.
 */
export function ToggleSwitch({
  checked,
  disabled,
  onChange,
  label,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 focus-visible:ring-offset-2 disabled:opacity-40 ${
        checked ? "bg-accent" : "bg-toggle-off"
      }`}
    >
      <span
        className={`inline-block h-6 w-6 rounded-full bg-white shadow-knob transition-transform duration-200 ${
          checked ? "translate-x-[22px]" : "translate-x-0.5"
        }`}
        aria-hidden="true"
      />
    </button>
  );
}