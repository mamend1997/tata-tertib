import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from '../ui';

const MONTHS = [
  { full: 'Januari', short: 'Jan' }, { full: 'Februari', short: 'Feb' },
  { full: 'Maret', short: 'Mar' }, { full: 'April', short: 'Apr' },
  { full: 'Mei', short: 'Mei' }, { full: 'Juni', short: 'Jun' },
  { full: 'Juli', short: 'Jul' }, { full: 'Agustus', short: 'Agu' },
  { full: 'September', short: 'Sep' }, { full: 'Oktober', short: 'Okt' },
  { full: 'November', short: 'Nov' }, { full: 'Desember', short: 'Des' }
];

function parseMonth(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function MonthPicker({ value, onChange, className, buttonClassName, ...attributes }) {
  const rootRef = useRef(null);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const parsed = parseMonth(value);
  const [viewYear, setViewYear] = useState(() => parsed?.year || new Date().getFullYear());

  useEffect(() => {
    if (open) setViewYear(parsed?.year || new Date().getFullYear());
  }, [open, parsed?.year]);

  function updatePosition() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(288, Math.max(180, window.innerWidth - 32));
    const gutter = Math.min(16, Math.max(0, (window.innerWidth - width) / 2));
    const left = Math.max(gutter, Math.min(rect.right - width, window.innerWidth - width - gutter));
    const height = 245;
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight && rect.top > height) top = rect.top - height - 6;
    setPosition({ top: Math.max(8, top), left, width });
  }

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = event => {
      if (!rootRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const reposition = () => updatePosition();
    reposition();
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);

  const label = parsed
    ? `${MONTHS[parsed.month - 1].full} ${parsed.year}`
    : 'Pilih bulan';

  function chooseMonth(month) {
    onChange(`${viewYear}-${String(month).padStart(2, '0')}`);
    setOpen(false);
  }

  function chooseCurrentMonth() {
    const valueNow = currentMonth();
    const now = parseMonth(valueNow);
    setViewYear(now.year);
    onChange(valueNow);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={cx('relative w-full', className)} data-month-picker {...attributes}>
      <button ref={triggerRef} type="button" className={cx('input flex items-center justify-between gap-2 text-left', buttonClassName)}
        onClick={() => {
          if (open) setOpen(false);
          else {
            updatePosition();
            setOpen(true);
          }
        }} aria-label={`Pilih bulan, ${label}`} aria-haspopup="dialog" aria-expanded={open}
        data-month-picker-trigger>
        <span className="truncate">{label}</span>
        <CalendarDays size={15} className="shrink-0 text-slate-500" />
      </button>
      {open && position ? createPortal(
        <div ref={popoverRef} role="dialog" aria-label="Pilih bulan"
          className="fixed rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"
          style={{ top: position.top, left: position.left, width: position.width, zIndex: 100 }}
          data-month-picker-popover>
          <div className="mb-2 flex items-center justify-between rounded-lg bg-slate-100 px-2 py-1">
            <button type="button" className="rounded-md p-1.5 text-slate-600 hover:bg-white" aria-label="Tahun sebelumnya"
              onClick={() => setViewYear(year => year - 1)}>
              <ChevronLeft size={16} />
            </button>
            <span className="text-[13px] font-bold text-slate-800" data-month-picker-year>{viewYear}</span>
            <button type="button" className="rounded-md p-1.5 text-slate-600 hover:bg-white" aria-label="Tahun berikutnya"
              onClick={() => setViewYear(year => year + 1)}>
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {MONTHS.map((month, index) => {
              const number = index + 1;
              const active = parsed?.year === viewYear && parsed.month === number;
              return (
                <button key={month.full} type="button"
                  className={cx('rounded-lg px-1.5 py-2 text-[12px] font-semibold transition-colors',
                    active ? 'bg-orange-600 text-white' : 'text-slate-600 hover:bg-orange-50 hover:text-orange-700')}
                  onClick={() => chooseMonth(number)} aria-label={`${month.full} ${viewYear}`}
                  aria-pressed={active} data-month-option={number}>
                  {month.short}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-end border-t border-slate-100 pt-2">
            <button type="button" className="text-[11.5px] font-semibold text-sky-700 hover:text-sky-900"
              onClick={chooseCurrentMonth} data-month-picker-current>
              Bulan ini
            </button>
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
