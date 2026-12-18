import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { parseSafeNumber } from "../../settings/settingsValidation";
import { ChevronIcon, ResetIcon } from "../Icons";

export const HelpTooltip: React.FC<{ text: string }> = ({ text }) => {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null);

  const show = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxW = 280;
    const left = Math.max(12, Math.min(window.innerWidth - maxW - 12, rect.left + rect.width / 2 - maxW / 2));
    const below = rect.top < 78;
    const top = below ? rect.bottom + 8 : rect.top - 8;
    setPos({ left, top, below });
  };

  const hide = () => setPos(null);

  useEffect(() => {
    if (!pos) return;
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [pos]);

  return (
    <>
      <span
        ref={triggerRef}
        className="st-help-tip"
        tabIndex={0}
        aria-label={text}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        ?
      </span>
      {pos &&
        createPortal(
          <div
            className={`st-portal-tooltip ${pos.below ? "below" : "above"}`}
            role="tooltip"
            style={{ left: pos.left, top: pos.top }}
          >
            {text}
          </div>,
          document.body
        )}
    </>
  );
};

interface SettingRowProps {
  id?: string;
  label: string;
  description?: string;
  unit?: string;
  warning?: string | null;
  error?: string | null;
  highlighted?: boolean;
  onResetField?: () => void;
  resetTitle?: string;
  children: React.ReactNode;
}

export const SettingRow: React.FC<SettingRowProps> = ({
  id,
  label,
  description,
  unit,
  error,
  highlighted,
  onResetField,
  resetTitle = "Reset field",
  children,
}) => (
  <div
    data-setting-id={id}
    className={`st-row ${highlighted ? "st-row-highlight" : ""} ${error ? "st-row-error" : ""}`}
  >
    <div className="st-row-top">
      <div className="st-row-info">
        <div className="st-row-label-line">
          <span className="st-row-label">{label}</span>
          {unit && <span className="st-unit-badge">{unit}</span>}
          {description && <HelpTooltip text={description} />}
        </div>
      </div>
      <div className="st-row-control">
        {children}
        {onResetField && (
          <button
            type="button"
            className="win-icon-btn st-field-reset"
            onClick={onResetField}
            title={resetTitle}
            aria-label={resetTitle}
          >
            <ResetIcon size={12} />
          </button>
        )}
      </div>
    </div>
    {error && <div className="st-inline-err">{error}</div>}
  </div>
);

interface ToggleSettingRowProps {
  id?: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  dangerHint?: boolean;
  warning?: string | null;
  highlighted?: boolean;
  onResetField?: () => void;
  onChange: (next: boolean) => void;
}

export const ToggleSettingRow: React.FC<ToggleSettingRowProps> = ({
  id,
  label,
  description,
  checked,
  disabled,
  dangerHint,
  warning,
  highlighted,
  onResetField,
  onChange,
}) => (
  <SettingRow
    id={id}
    label={label}
    description={description}
    warning={warning}
    highlighted={highlighted}
    onResetField={onResetField}
  >
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`win-switch ${checked ? "on" : ""} ${dangerHint && checked ? "danger" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="win-switch-thumb" />
    </button>
  </SettingRow>
);

interface SafeNumberInputProps {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  onCommit: (nextVal: number) => void;
}

export const SafeNumberInput: React.FC<SafeNumberInputProps> = ({
  id,
  value,
  min,
  max,
  step = 1,
  disabled,
  ariaLabel,
  className = "win-input st-num-input",
  onCommit,
}) => {
  const [text, setText] = useState(() => String(value));
  const [localErr, setLocalErr] = useState<string | null>(null);

  useEffect(() => {
    setText(String(value));
    setLocalErr(null);
  }, [value]);

  const handleChange = (raw: string) => {
    setText(raw);
    const parsed = parseSafeNumber(raw);
    if (parsed === null) {
      if (raw.trim() === "") {
        setLocalErr(`Enter a number (${min}–${max})`);
      } else {
        setLocalErr("Invalid number");
      }
      return;
    }
    if (parsed < min || parsed > max) {
      setLocalErr(`Range: ${min} to ${max}`);
      return;
    }
    setLocalErr(null);
    onCommit(parsed);
  };

  const handleBlur = () => {
    const parsed = parseSafeNumber(text);
    if (parsed === null || parsed < min || parsed > max) {
      setText(String(value));
      setLocalErr(null);
    } else {
      setText(String(parsed));
    }
  };

  return (
    <div className="st-num-wrap">
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={ariaLabel}
        className={`${className} ${localErr ? "invalid" : ""}`}
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
      />
      {localErr && <span className="st-num-err">{localErr}</span>}
    </div>
  );
};

interface AdvancedExpanderProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export const AdvancedExpander: React.FC<AdvancedExpanderProps> = ({
  title,
  summary,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="st-expander">
      <button
        type="button"
        className="st-expander-head"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronIcon size={13} rotated={open} />
        <span className="st-expander-title">{title}</span>
        {summary && <span className="st-expander-summary">{summary}</span>}
      </button>
      {open && <div className="st-expander-body">{children}</div>}
    </div>
  );
};
