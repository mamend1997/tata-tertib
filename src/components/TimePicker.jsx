import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock3 } from 'lucide-react';
import { cx } from '../ui';

function parseTime(value) {
  const match = /^(\d{2}):(\d{2})/.exec(String(value || ''));
  if (!match) return null;
  const hour = Number(match[1]), minute = Number(match[2]);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function period(hour) {
  if (hour < 11) return 'Pagi';
  if (hour < 15) return 'Siang';
  if (hour < 19) return 'Sore';
  return 'Malam';
}

export default function TimePicker({ value = '', onChange, className, disabled, ...attributes }) {
  const id = useId();
  const rootRef = useRef(null);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  const selected = parseTime(value);
  const now = new Date();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const [draftHour, setDraftHour] = useState(selected?.hour ?? now.getHours());
  const [draftMinute, setDraftMinute] = useState(selected?.minute ?? now.getMinutes());
  const [part, setPart] = useState('hour');
  const dialogId = `time-picker-${id.replace(/:/g, '')}`;
  const draftText = `${pad(draftHour)}:${pad(draftMinute)}`;

  function updatePosition() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(440, window.innerWidth - 24);
    const height = 560;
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

  function openPicker() {
    const current = parseTime(value) || { hour: now.getHours(), minute: now.getMinutes() };
    setDraftHour(current.hour);
    setDraftMinute(current.minute);
    setPart('hour');
    updatePosition();
    setOpen(true);
  }

  function emit(hour = draftHour, minute = draftMinute) {
    const next = `${pad(hour)}:${pad(minute)}`;
    onChange?.({ target: { value: next }, currentTarget: { value: next } });
    setOpen(false);
  }

  const values = part === 'hour'
    ? Array.from({ length: 24 }, (_, hour) => ({
      value: hour,
      radius: hour < 12 ? 103 : 68,
      angle: ((hour % 12) / 12) * Math.PI * 2 - Math.PI / 2,
      label: pad(hour)
    }))
    : Array.from({ length: 12 }, (_, index) => {
      const minute = index * 5;
      return {
        value: minute,
        radius: 103,
        angle: (index / 12) * Math.PI * 2 - Math.PI / 2,
        label: pad(minute)
      };
    });

  return (
    <div ref={rootRef} className="relative w-full" data-custom-time-picker>
      <button ref={triggerRef} type="button" className={cx('input flex items-center justify-between gap-2 text-left', className)}
        disabled={disabled} onClick={() => open ? setOpen(false) : openPicker()}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={dialogId}
        aria-label={selected ? `Jam ${pad(selected.hour)}:${pad(selected.minute)}` : 'Pilih jam'}
        data-time-picker-trigger>
        <span className={cx('truncate', !selected && 'text-slate-400')}>{selected ? `${pad(selected.hour)}:${pad(selected.minute)}` : 'Pilih jam'}</span>
        <Clock3 size={16} className="shrink-0 text-slate-500" />
      </button>
      <input {...attributes} type="time" value={value || ''} disabled={disabled} onChange={onChange}
        aria-hidden="true" tabIndex={-1} className="custom-time-native"
        style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none', zIndex: -1 }} />
      {open && position ? createPortal(
        <div ref={popoverRef} id={dialogId} role="dialog" aria-label="Pilih jam"
          className="fixed rounded-[24px] border border-slate-200 bg-white p-4 shadow-2xl"
          style={{ top: position.top, left: position.left, width: position.width, zIndex: 110 }}
          data-time-picker-popover>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-[32px] font-bold leading-none tracking-tight text-slate-800">
              <button type="button" className={cx('rounded-lg px-2 py-1', part === 'hour' ? 'bg-orange-50 text-orange-700' : '')}
                onClick={() => setPart('hour')} aria-label="Pilih jam" data-time-hour-display>
                {pad(draftHour)}
              </button>
              <span className="text-slate-400">:</span>
              <button type="button" className={cx('rounded-lg px-2 py-1', part === 'minute' ? 'bg-orange-50 text-orange-700' : '')}
                onClick={() => setPart('minute')} aria-label="Pilih menit" data-time-minute-display>
                {pad(draftMinute)}
              </button>
            </div>
            <span className="rounded-full bg-orange-50 px-3 py-1.5 text-[11px] font-semibold text-orange-700">{period(draftHour)}</span>
          </div>
          <div className="relative mx-auto mt-4 h-[264px] w-[264px] max-w-full rounded-full bg-slate-100" data-time-clock-face>
            <div className="absolute left-1/2 top-1/2 h-[2px] w-[92px] origin-left bg-orange-500"
              style={{ transform: `rotate(${(part === 'hour' ? draftHour % 12 : draftMinute / 5) * 30 - 90}deg)` }} />
            <span className="absolute left-1/2 top-1/2 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-600" />
            {values.map(item => {
              const x = 132 + Math.cos(item.angle) * item.radius;
              const y = 132 + Math.sin(item.angle) * item.radius;
              const active = part === 'hour' ? draftHour === item.value : Math.floor(draftMinute / 5) * 5 === item.value;
              return (
                <button key={item.value} type="button"
                  className={cx('absolute z-20 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[12px] font-semibold transition',
                    active ? 'bg-orange-600 text-white shadow-soft' : 'text-slate-700 hover:bg-white hover:text-orange-700')}
                  style={{ left: x, top: y }}
                  aria-label={part === 'hour' ? `Jam ${item.label}` : `Menit ${item.label}`}
                  aria-pressed={active}
                  onClick={() => {
                    if (part === 'hour') {
                      setDraftHour(item.value);
                      setPart('minute');
                    } else {
                      setDraftMinute(item.value);
                    }
                  }}
                  data-time-option={item.value}>
                  {item.label}
                </button>
              );
            })}
          </div>
          {part === 'minute' ? (
            <label className="mt-3 flex items-center justify-center gap-2 text-[11.5px] font-semibold text-slate-500">
              Menit
              <input type="number" min="0" max="59" inputMode="numeric" className="input !w-[76px] text-center"
                value={pad(draftMinute)} onChange={event => {
                  const parsed = Number(event.target.value);
                  if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 59) setDraftMinute(parsed);
                }} aria-label="Menit tepat" data-time-minute-input />
            </label>
          ) : <p className="mt-3 text-center text-[11px] text-slate-400">Pilih jam pada lingkaran luar atau dalam</p>}
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <button type="button" className="inline-flex items-center gap-1 text-[12px] font-semibold text-orange-700 hover:text-orange-800"
              onClick={() => {
                const current = new Date();
                setDraftHour(current.getHours());
                setDraftMinute(current.getMinutes());
                setPart('minute');
              }} data-time-now>
              <Clock3 size={14} /> Sekarang
            </button>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Batal</button>
              <button type="button" className="btn-primary btn-sm" onClick={() => emit()} data-time-confirm>
                <Check size={13} /> Pilih
              </button>
            </div>
          </div>
          <span className="sr-only" aria-live="polite">{draftText}</span>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
