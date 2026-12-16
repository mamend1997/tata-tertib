import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cx } from '../ui';

function textOf(children) {
  return React.Children.toArray(children).map(child => {
    if (typeof child === 'string' || typeof child === 'number') return String(child);
    if (React.isValidElement(child)) return textOf(child.props.children);
    return '';
  }).join('');
}

function readOptions(children, group = '', result = []) {
  React.Children.forEach(children, child => {
    if (!React.isValidElement(child)) return;
    if (child.type === 'option') {
      const label = child.props.children;
      const text = textOf(label);
      result.push({
        value: String(child.props.value ?? text),
        label,
        text,
        group,
        disabled: !!child.props.disabled
      });
    } else if (child.type === 'optgroup') {
      readOptions(child.props.children, child.props.label || group, result);
    } else if (child.type === React.Fragment) {
      readOptions(child.props.children, group, result);
    }
  });
  return result;
}

export default function Dropdown({
  children, value, defaultValue, onChange, className, disabled, multiple = false,
  onFocus, onBlur, style, ...attributes
}) {
  const id = useId();
  const rootRef = useRef(null);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [position, setPosition] = useState(null);
  const options = useMemo(() => readOptions(children), [children]);
  const [internalValue, setInternalValue] = useState(() => {
    const initial = defaultValue ?? options[0]?.value ?? '';
    return multiple ? (Array.isArray(initial) ? initial.map(String) : initial ? [String(initial)] : []) : String(initial);
  });
  const currentValue = value !== undefined
    ? (multiple ? (Array.isArray(value) ? value.map(String) : []) : String(value ?? ''))
    : internalValue;
  const selectedValues = multiple ? currentValue : [currentValue];
  const selected = options.filter(option => selectedValues.includes(option.value));
  const selectedLabel = multiple
    ? (selected.length ? `${selected.length} dipilih` : 'Pilih...')
    : (selected[0]?.label || options.find(option => option.value === '')?.label || 'Pilih...');
  const filtered = options.filter(option =>
    `${option.group} ${option.text}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );
  const listId = `dropdown-list-${id.replace(/:/g, '')}`;

  function updatePosition() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 24);
    const below = Math.max(0, window.innerHeight - rect.bottom - 8);
    const above = Math.max(0, rect.top - 8);
    const optionRows = filtered.length;
    const groupRows = new Set(filtered.map(option => option.group).filter(Boolean)).size;
    const wantedHeight = optionRows
      ? Math.min(390, 72 + optionRows * 36 + groupRows * 20)
      : 126;
    const openAbove = below < wantedHeight && above > below;
    const available = openAbove ? above : below;
    const maxHeight = Math.max(0, Math.min(390, available));
    const measuredHeight = popoverRef.current?.getBoundingClientRect().height;
    const sameHeightLimit = position && Math.abs(position.maxHeight - maxHeight) < 1;
    const height = Math.min(maxHeight, sameHeightLimit && measuredHeight ? measuredHeight : wantedHeight);
    let left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    let top = openAbove ? rect.top - height - 6 : rect.bottom + 6;
    top = Math.max(8, Math.min(top, window.innerHeight - height - 8));
    setPosition(previous => {
      const next = { top, left, width, maxHeight };
      return previous
        && Math.abs(previous.top - next.top) < 1
        && Math.abs(previous.left - next.left) < 1
        && Math.abs(previous.width - next.width) < 1
        && Math.abs(previous.maxHeight - next.maxHeight) < 1
        ? previous
        : next;
    });
  }

  useLayoutEffect(() => {
    if (!open) return undefined;
    const outside = event => {
      if (!rootRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false);
    };
    const keydown = event => {
      if (event.key === 'Escape') {
        setOpen(false);
        setSearch('');
        triggerRef.current?.focus();
      }
      if (event.key === 'ArrowDown' && event.target === popoverRef.current?.querySelector('input')) {
        event.preventDefault();
        popoverRef.current?.querySelector('[data-dropdown-option]:not(:disabled)')?.focus();
      }
    };
    const reposition = () => updatePosition();
    reposition();
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keydown);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keydown);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open, search, filtered.length, position?.maxHeight]);

  function emit(nextValue) {
    const next = multiple ? nextValue : String(nextValue);
    if (value === undefined) setInternalValue(next);
    onChange?.({ target: { value: multiple ? next : String(next) }, currentTarget: { value: multiple ? next : String(next) } });
  }

  function choose(option) {
    if (option.disabled) return;
    if (multiple) {
      const next = selectedValues.includes(option.value)
        ? selectedValues.filter(item => item !== option.value)
        : [...selectedValues, option.value];
      emit(next);
    } else {
      emit(option.value);
      setOpen(false);
      setSearch('');
      triggerRef.current?.focus();
    }
  }

  function handleNativeChange(event) {
    const next = multiple
      ? Array.from(event.target.selectedOptions, option => option.value)
      : event.target.value;
    if (value === undefined) setInternalValue(next);
    onChange?.(event);
  }

  let lastGroup = null;
  return (
    <div ref={rootRef} className="relative w-full" data-custom-dropdown>
      <button ref={triggerRef} type="button" className={cx('input flex items-center justify-between gap-2 text-left', className)}
        style={style} disabled={disabled} onFocus={onFocus} onBlur={onBlur}
        onClick={() => {
          if (open) setOpen(false);
          else {
            updatePosition();
            setOpen(true);
          }
        }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            updatePosition();
            setOpen(true);
          }
        }}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        aria-label={attributes['aria-label']} data-dropdown-trigger>
        <span className="min-w-0 flex-1 truncate">{selectedLabel}</span>
        <ChevronDown size={16} className={cx('shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      <select {...attributes} className={cx(className, 'custom-dropdown-native')} value={currentValue}
        multiple={multiple} disabled={disabled} onChange={handleNativeChange} aria-hidden="true" tabIndex={-1}
        style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none', zIndex: -1 }}>
        {children}
      </select>
      {open && position ? createPortal(
        <div ref={popoverRef} className="fixed overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          style={{ top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight, zIndex: 110 }}
          data-dropdown-popover>
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input autoFocus type="search" className="input !py-2 !pl-9 text-[12.5px]" value={search}
                onChange={event => setSearch(event.target.value)} placeholder="Cari pilihan..."
                aria-label="Cari pilihan" />
            </div>
          </div>
          <div id={listId} role="listbox" aria-multiselectable={multiple || undefined}
            className="max-h-[320px] overflow-y-auto p-1.5" data-dropdown-options>
            {filtered.map((option, index) => {
              const showGroup = option.group && option.group !== lastGroup;
              if (showGroup) lastGroup = option.group;
              const active = selectedValues.includes(option.value);
              return (
                <React.Fragment key={`${option.group}-${option.value}-${index}`}>
                  {showGroup ? <p className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">{option.group}</p> : null}
                  <button type="button" role="option" aria-selected={active} disabled={option.disabled}
                    className={cx('flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] transition-colors',
                      active ? 'bg-orange-50 font-semibold text-orange-700' : 'text-slate-700 hover:bg-slate-50',
                      option.disabled && 'cursor-not-allowed opacity-50')}
                    onClick={() => choose(option)} data-dropdown-option={option.value}>
                    <span className="min-w-0 truncate">{option.label}</span>
                    {active ? <Check size={14} className="shrink-0 text-orange-600" /> : null}
                  </button>
                </React.Fragment>
              );
            })}
            {!filtered.length ? <p className="px-3 py-5 text-center text-[12px] text-slate-400">Tidak ada pilihan.</p> : null}
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
