'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { useFloatingMenu } from './use-floating-menu';
import { blurActiveFormControl } from '@/lib/ui/blur-active-control';

// The themed select used across the app; native <select> menus are drawn by the OS
// and ignore the reading-room theme.
// portalContainer: where the menu renders; a modal <dialog> must pass itself so the menu sits in the top layer.
// An option can start a titled section (section) and say itself whether it is chosen (selected),
// so one menu can hold two choices, e.g. the sort order and Read / Unread. displayLabel replaces
// the trigger's text.
export default function Dropdown({ value, options, onChange, label, leadingIcon, compact = false, className = '', menuSize = 'sort', dismissGuard, onOpen, portalContainer, displayLabel = null }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  useFloatingMenu(open, triggerRef, popupRef);
  const selected = options.find((option) => option.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;

    function close(event) {
      if (!rootRef.current?.contains(event.target) && !popupRef.current?.contains(event.target)) {
        setOpen(false);
        blurActiveFormControl(rootRef.current);
      }
    }
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        blurActiveFormControl(rootRef.current);
      }
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function choose(nextValue) {
    onChange(nextValue);
    setOpen(false);
    blurActiveFormControl(rootRef.current);
  }

  function closeFromBackdrop(event) {
    const dismiss = () => {
      setOpen(false);
      blurActiveFormControl(rootRef.current);
    };
    if (event.type === 'pointerdown') dismissGuard?.mark(event, dismiss);
    event.stopPropagation();
    if (event.type === 'click') event.preventDefault();
    if (event.type === 'click') dismiss();
  }

  return (
    <div className={`bookshelf-dropdown ${compact ? 'compact' : ''} ${className}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        title={label}
        data-interaction-debug="dropdown-trigger"
        onClick={() => setOpen((current) => { if (!current) onOpen?.(); return !current; })}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onOpen?.();
            setOpen(true);
          }
        }}
      >
        {leadingIcon}
        <span>{displayLabel || (compact ? (selected?.shortLabel || selected?.label) : selected?.label)}</span>
        <ChevronDown size={14} />
      </button>
      {open && createPortal(
        <>
          <div
            className="dropdown-dismiss-backdrop"
            aria-hidden="true"
            data-interaction-debug="menu-backdrop"
            onPointerDownCapture={closeFromBackdrop}
            onPointerUp={(event) => event.stopPropagation()}
            onPointerCancel={(event) => {
              dismissGuard?.clear();
              event.stopPropagation();
            }}
            onClick={closeFromBackdrop}
          />
          <div ref={popupRef} className={`dropdown-popover app-floating-menu dropdown-${menuSize}-menu`} role="listbox" aria-label={label} data-interaction-debug="dropdown-menu">
            {options.map((option, index) => {
              const chosen = option.selected ?? option.value === value;
              const heading = option.section && option.section !== options[index - 1]?.section;
              return [
              heading && <div key={`section-${option.section}`} className="dropdown-section-label" role="presentation">{option.section}</div>,
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={chosen}
                className={chosen ? 'active' : ''}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  choose(option.value);
                }}
              >
                <span className="dropdown-option-label">{option.icon}{option.label}</span>
                {chosen && <Check size={14} />}
              </button>,
              ];
            })}
          </div>
        </>, (typeof portalContainer === 'function' ? portalContainer() : portalContainer) || document.body
      )}
    </div>
  );
}
