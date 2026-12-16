import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from '../ui';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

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
    const width = Math.min(360, window.innerWidth - 24);
    const height = 385;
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
  const offset = (first.getDay() + 6) % 7;
  const gridStart = new Date(view.getFullYear(), view.getMonth(), 1 - offset);
  const days = Array.from({ length: 42 }, (_, index) =>
    new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index)
  );
  const minValue = min || '';
  const maxValue = max || '';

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
          className="fixed rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"
          style={{ top: position.top, left: position.left, width: position.width, zIndex: 110 }}
          data-date-picker-popover>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-orange-50 hover:text-orange-700"
              onClick={() => shiftMonth(-1)} aria-label="Bulan sebelumnya" data-date-prev>
              <ChevronLeft size={17} />
            </button>
            <div className="text-center text-[13px] font-bold text-slate-800" data-date-month>
              {MONTHS[view.getMonth()]} {view.getFullYear()}
            </div>
            <button type="button" className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-orange-50 hover:text-orange-700"
              onClick={() => shiftMonth(1)} aria-label="Bulan berikutnya" data-date-next>
              <ChevronRight size={17} />
            </button>
          </div>
          <div id={listId} className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-label="Kalender tanggal">
            {WEEKDAYS.map(day => <span key={day} className="py-1.5 text-[10px] font-semibold text-slate-400">{day}</span>)}
            {days.map(date => {
              const iso = isoDate(date);
              const outsideMonth = date.getMonth() !== view.getMonth();
              const active = selected && isoDate(selected) === iso;
              const todayActive = isoDate(today) === iso;
              const isDisabled = !!disabled || (!!minValue && iso < minValue) || (!!maxValue && iso > maxValue);
              return (
                <button key={iso} type="button" role="gridcell" disabled={isDisabled}
                  className={cx('mx-auto grid h-9 w-9 place-items-center rounded-xl text-[12px] font-semibold transition',
                    active ? 'bg-orange-600 text-white shadow-soft' : todayActive ? 'border border-orange-300 text-orange-700' : 'text-slate-700 hover:bg-orange-50 hover:text-orange-700',
                    outsideMonth && !active && 'text-slate-300',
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
            <button type="button" className="rounded-lg bg-orange-50 px-2.5 py-1.5 text-[11px] font-semibold text-orange-700 hover:bg-orange-100"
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
