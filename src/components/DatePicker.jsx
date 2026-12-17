import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from '../ui';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function parseDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1])
    && date.getMonth() === Number(match[2]) - 1
    && date.getDate() === Number(match[3]) ? date : null;
}

function isoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateLabel(date) {
  if (!date) return 'Pilih tanggal';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export default function DatePicker({ value = '', onChange, className, disabled, min, max, ...attributes }) {
  const id = useId();
  const rootRef = useRef(null);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  const selected = parseDate(value);
  const today = new Date();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const [view, setView] = useState(() => selected || today);
  const listId = `date-picker-${id.replace(/:/g, '')}`;

  useEffect(() => {
    if (open) setView(selected || new Date());
  }, [open, value]);

  function updatePosition() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(560, window.innerWidth - 24);
    const height = Math.min(410, window.innerHeight - 16);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight && rect.top > height) top = rect.top - height - 6;
    setPosition({ top: Math.max(8, top), left, width });
  }

  useEffect(() => {
    if (!open) return undefined;
    const outside = event => {
      if (!rootRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false);
    };
    const keydown = event => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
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
  }, [open]);

  function emit(date) {
    const next = isoDate(date);
    onChange?.({ target: { value: next }, currentTarget: { value: next } });
    setOpen(false);
  }

  function shiftMonth(amount) {
    setView(current => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  }

  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const offset = first.getDay();
  const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((offset + daysInMonth) / 7) * 7;
  const days = Array.from({ length: cellCount }, (_, index) => {
    const day = index - offset + 1;
    return day > 0 && day <= daysInMonth ? new Date(view.getFullYear(), view.getMonth(), day) : null;
  });
  const minValue = min || '';
  const maxValue = max || '';
  const yearOf = date => {
    const match = /^(\d{4})-/.exec(String(date || ''));
    return match ? Number(match[1]) : null;
  };
  const yearStart = Math.min(yearOf(minValue) ?? today.getFullYear() - 120, view.getFullYear());
  const yearEnd = Math.max(yearOf(maxValue) ?? today.getFullYear() + 20, view.getFullYear());
  const years = Array.from({ length: yearEnd - yearStart + 1 }, (_, index) => yearEnd - index);

  return (
    <div ref={rootRef} className="relative w-full" data-custom-date-picker>
      <button ref={triggerRef} type="button" className={cx('input flex items-center justify-between gap-2 text-left', className)}
        disabled={disabled} onClick={() => {
          if (open) setOpen(false);
          else {
            updatePosition();
            setOpen(true);
          }
        }}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={listId}
        aria-label={selected ? `Tanggal ${dateLabel(selected)}` : 'Pilih tanggal'}
        data-date-picker-trigger>
        <span className={cx('truncate', !selected && 'text-slate-400')}>{dateLabel(selected)}</span>
        <CalendarDays size={16} className="shrink-0 text-slate-500" />
      </button>
      <input {...attributes} type="date" value={value || ''} min={min} max={max} disabled={disabled}
        onChange={onChange} aria-hidden="true" tabIndex={-1} className="custom-date-native"
        style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none', zIndex: -1 }} />
      {open && position ? createPortal(
        <div ref={popoverRef} role="dialog" aria-label="Pilih tanggal"
          className="fixed overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"
          style={{ top: position.top, left: position.left, width: position.width, maxHeight: 'calc(100dvh - 16px)', overflowY: 'auto', zIndex: 110 }}
          data-date-picker-popover>
          <div className="mb-3 flex items-center gap-2">
            <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 transition hover:bg-emerald-100"
              onClick={() => shiftMonth(-1)} aria-label="Bulan sebelumnya" data-date-prev>
              <ChevronLeft size={17} />
            </button>
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Pilih bulan</span>
              <select className="h-11 w-full appearance-none rounded-xl border border-emerald-200 bg-emerald-50 px-3 pr-9 text-[13px] font-semibold text-emerald-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              value={view.getMonth()} onChange={event => setView(current => new Date(current.getFullYear(), Number(event.target.value), 1))}
              aria-label="Pilih bulan" data-date-month>
              {MONTHS.map((month, index) => <option key={month} value={index}>{month}</option>)}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-emerald-800" />
            </label>
            <label className="relative w-[30%] min-w-[78px]">
              <span className="sr-only">Pilih tahun</span>
              <select className="h-11 w-full appearance-none rounded-xl border border-emerald-200 bg-emerald-50 px-3 pr-9 text-[13px] font-semibold text-emerald-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              value={view.getFullYear()} onChange={event => setView(current => new Date(Number(event.target.value), current.getMonth(), 1))}
              aria-label="Pilih tahun" data-date-year>
              {years.map(year => <option key={year} value={year}>{year}</option>)}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-emerald-800" />
            </label>
            <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 transition hover:bg-emerald-100"
              onClick={() => shiftMonth(1)} aria-label="Bulan berikutnya" data-date-next>
              <ChevronRight size={17} />
            </button>
          </div>
          <div id={listId} className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-label="Kalender tanggal">
            {WEEKDAYS.map(day => <span key={day} className="py-1.5 text-[10px] font-semibold text-slate-400">{day}</span>)}
            {days.map((date, index) => {
              if (!date) return <span key={`empty-${index}`} aria-hidden="true" />;
              const iso = isoDate(date);
              const active = selected && isoDate(selected) === iso;
              const todayActive = isoDate(today) === iso;
              const isDisabled = !!disabled || (!!minValue && iso < minValue) || (!!maxValue && iso > maxValue);
              return (
                <button key={iso} type="button" role="gridcell" disabled={isDisabled}
                className={cx('mx-auto grid h-10 w-10 place-items-center rounded-xl border text-[12px] font-semibold transition',
                  active ? 'border-emerald-600 bg-emerald-600 text-white shadow-soft' : todayActive ? 'border-orange-300 bg-white text-orange-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
                    isDisabled && 'cursor-not-allowed opacity-35')}
                  aria-label={date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                  aria-selected={!!active} onClick={() => emit(date)} data-date-option={iso}>
                  {date.getDate()}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
            <span className="text-[11px] text-slate-400">{selected ? dateLabel(selected) : 'Belum dipilih'}</span>
            <button type="button" className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              onClick={() => emit(today)} disabled={disabled || (!!minValue && isoDate(today) < minValue) || (!!maxValue && isoDate(today) > maxValue)}
              data-date-today>
              Hari ini
            </button>
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
