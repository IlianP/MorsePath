/** Kleine Bausteine: Symbole, Auswahl, Blatt (Dialog), Regler, Schalter. */

import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { strings } from '../i18n';

const tr = strings({
  close: ['Schließen', 'Close'],
});

/* ---------- Symbole ---------- */

export type IconName = 'play' | 'stop' | 'replay' | 'gear' | 'close' | 'check' | 'cross' | 'backspace' | 'hint' | 'antenna' | 'car' | 'mic' | 'copy' | 'expand' | 'shrink' | 'alert';

const ICONS: Record<IconName, { d: string; fill?: boolean }> = {
  play: { d: 'M8 5.2v13.6a1 1 0 0 0 1.5.86l11.3-6.8a1 1 0 0 0 0-1.72L9.5 4.34A1 1 0 0 0 8 5.2z', fill: true },
  stop: { d: 'M7.5 6h9A1.5 1.5 0 0 1 18 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 16.500v-9A1.5 1.5 0 0 1 7.5 6z', fill: true },
  replay: { d: 'M4 4.500V9.500h5M4.6 9.500A8 8 0 1 1 4 12.8' },
  // Zahnkranz mit acht Zähnen und Nabe
  gear: {
    d: 'M10.15 5.56L10.63 2.80L13.37 2.80L13.85 5.56L15.25 6.14L17.53 4.52L19.48 6.47L17.86 8.75L18.44 10.15L21.20 10.63L21.20 13.37L18.44 13.85L17.86 15.25L19.48 17.53L17.53 19.48L15.25 17.86L13.85 18.44L13.37 21.20L10.63 21.20L10.15 18.44L8.75 17.86L6.47 19.48L4.52 17.53L6.14 15.25L5.56 13.85L2.80 13.37L2.80 10.63L5.56 10.15L6.14 8.75L4.52 6.47L6.47 4.52L8.75 6.14zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  },
  close: { d: 'M6 6l12 12M18 6L6 18' },
  check: { d: 'M4.5 12.500l5 5L19.5 7' },
  cross: { d: 'M6 6l12 12M18 6L6 18' },
  backspace: { d: 'M9 5.500h10.500a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9L3 12zM11.5 9.500l5 5M16.5 9.500l-5 5' },
  hint: { d: 'M9.5 18h5M10.5 21h3M8.7 15.200A6 6 0 1 1 15.3 15.200c-.500.4-.800.9-.800 1.300h-5c0-.400-.300-.900-.800-1.300z' },
  car: { d: 'M4.500 17v-4l1.700-4.700A2 2 0 0 1 8.100 7h7.800a2 2 0 0 1 1.900 1.300L19.500 13v4a.5.5 0 0 1-.5.5h-1.500a.5.5 0 0 1-.5-.5v-1h-10v1a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5zM4.500 13h15M8 14.500h.01M16 14.500h.01' },
  alert: { d: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 0 0 0-17zM12 7.500v5.500M12 16.300v.2' },
  expand: { d: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' },
  shrink: { d: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' },
  copy: { d: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1' },
  mic: { d: 'M12 3.500a3 3 0 0 0-3 3V11a3 3 0 0 0 6 0V6.500a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.500M9 20.500h6' },
  antenna: { d: 'M12 21V7M12 12.500L6.5 5.500M12 12.500l5.5-7M8.5 21h7' },
};

export function Icon({ name, class: cls }: { name: IconName; class?: string }) {
  const icon = ICONS[name];
  return (
    <svg class={`kt-icon${icon.fill ? ' kt-icon-fill' : ''}${cls ? ' ' + cls : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={icon.d} />
    </svg>
  );
}

/* ---------- Symbolschaltfläche ---------- */

export interface IconButtonProps {
  icon: IconName;
  /** Zugänglicher Name (wird nicht sichtbar angezeigt) */
  label: string;
  onClick?: (e: MouseEvent) => void;
  /** quiet = ohne Rand, ring = Messingrand, solid = Messing gefüllt */
  variant?: 'quiet' | 'ring' | 'solid';
  size?: 'm' | 'l';
  disabled?: boolean;
  pressed?: boolean;
  class?: string;
}

export function IconButton({ icon, label, onClick, variant = 'quiet', size = 'm', disabled, pressed, class: cls }: IconButtonProps) {
  return (
    <button
      type="button"
      class={`kt-iconbtn${variant !== 'quiet' ? ` kt-iconbtn-${variant}` : ''}${size === 'l' ? ' kt-iconbtn-l' : ''}${cls ? ' ' + cls : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );
}

/* ---------- Auswahl (Segmented) ---------- */

export interface SegOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string | number> {
  options: SegOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Zugänglicher Name der Gruppe */
  label: string;
  /** Schmale Variante, die nur so breit ist wie ihr Inhalt (z. B. DE | EN) */
  compact?: boolean;
  class?: string;
}

export function Segmented<T extends string | number>({ options, value, onChange, label, compact, class: cls }: SegmentedProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    onChange(options[next].value);
    (root.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div class={`kt-seg${compact ? ' kt-seg-compact' : ''}${cls ? ' ' + cls : ''}`} role="radiogroup" aria-label={label} ref={root}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            class={`kt-seg-btn${compact ? ' kt-seg-btn-compact' : ''}${on ? ' kt-seg-on' : ''}`}
            onClick={() => {
              if (!on) onChange(o.value);
            }}
            onKeyDown={(e) => move(e, i)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Blatt: unten angedockt auf dem Telefon, mittig am Schreibtisch ---------- */

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ComponentChildren;
  class?: string;
}

/** Nutzt das native <dialog>: Fokus bleibt im Blatt, Esc schließt, der Hintergrund ist gesperrt. */
export function Sheet({ open, onClose, title, children, class: cls }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!open || el.open) return;
    // Beim Schließen kehrt der Fokus dorthin zurück, wo er vorher war.
    const before = document.activeElement as HTMLElement | null;
    el.showModal();
    return () => {
      if (before && before.isConnected) before.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      class={`kt-sheet${cls ? ' ' + cls : ''}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Klick auf den abgedunkelten Hintergrund schließt.
        if (e.target === ref.current) onClose();
      }}
    >
      <div class="kt-sheet-head">
        <h2 id={id}>{title}</h2>
        <IconButton icon="close" label={tr('close')} onClick={onClose} />
      </div>
      <div class="kt-sheet-body">{children}</div>
    </dialog>
  );
}

/* ---------- Regler ---------- */

export interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Anzeige des Werts, z. B. v => `${v} Hz` */
  format?: (value: number) => string;
  /** Erklärzeile unter dem Regler */
  hint?: ComponentChildren;
  /** Zusatz rechts neben dem Wert, z. B. eine Schaltfläche für den Testton */
  action?: ComponentChildren;
  class?: string;
}

export function SliderRow({ label, value, min, max, step = 1, onChange, format, hint, action, class: cls }: SliderRowProps) {
  const id = useId();
  const text = format ? format(value) : String(value);
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div class={`kt-fieldrow${cls ? ' ' + cls : ''}`}>
      <div class="spread">
        <label class="kt-fieldlabel" for={id}>
          {label}
        </label>
        <span class="row">
          <span class="kt-value">{text}</span>
          {action}
        </span>
      </div>
      <input
        id={id}
        class="kt-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        style={{ '--kt-fill': `${fill.toFixed(1)}%` }}
        onInput={(e) => onChange(Number((e.currentTarget as HTMLInputElement).value))}
      />
      {hint && <p class="kt-hint">{hint}</p>}
    </div>
  );
}

/* ---------- Schalter ---------- */

export interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: ComponentChildren;
  class?: string;
}

export function Toggle({ label, checked, onChange, hint, class: cls }: ToggleProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} class={`kt-toggle${cls ? ' ' + cls : ''}`} onClick={() => onChange(!checked)}>
      <span class="kt-toggle-text">
        <span class="kt-fieldlabel">{label}</span>
        {hint && <span class="kt-hint">{hint}</span>}
      </span>
      <span class="kt-toggle-track" aria-hidden="true" />
    </button>
  );
}
