import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock3, Moon, Sun } from 'lucide-react';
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
    const width = Math.min(480, window.innerWidth - 24);
    const height = Math.min(680, window.innerHeight - 16);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight) top = rect.top - height - 6;
    top = Math.max(8, Math.min(top, window.innerHeight - height - 8));
    setPosition({ top, left, width });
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

  const dialSize = position
    ? Math.min(part === 'minute' ? 368 : 340, Math.max(264, position.width - 48))
    : 340;
  const dialCenter = dialSize / 2;
  const hourValues = Array.from({ length: 24 }, (_, hour) => ({
    value: hour,
    radius: dialSize * (hour < 12 ? 0.382 : 0.253),
    angle: ((hour % 12) / 12) * Math.PI * 2 - Math.PI / 2,
    label: pad(hour)
  }));
  const minuteLabels = Array.from({ length: 12 }, (_, index) => {
    const minute = index * 5;
    return {
      value: minute,
      radius: dialSize * 0.325,
      angle: (index / 12) * Math.PI * 2 - Math.PI / 2,
      label: pad(minute)
    };
  });
  const handAngle = part === 'hour'
    ? (draftHour % 12) * 30 - 90
    : draftMinute * 6 - 90;
  const handRadius = part === 'hour'
    ? dialSize * (draftHour < 12 ? 0.382 : 0.253)
    : dialSize * 0.36;
  const minuteMarker = {
    left: dialCenter + Math.cos(handAngle * Math.PI / 180) * handRadius,
    top: dialCenter + Math.sin(handAngle * Math.PI / 180) * handRadius
  };
  const periodIcon = draftHour >= 6 && draftHour < 18 ? Sun : Moon;
  const PeriodIcon = periodIcon;

  function chooseMinuteFromPoint(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const angle = (Math.atan2(dy, dx) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    setDraftMinute(Math.round((angle / (Math.PI * 2)) * 60) % 60);
  }

  function stepMinute(amount) {
    setDraftMinute(current => (current + amount + 60) % 60);
  }

  const values = part === 'hour' ? hourValues : minuteLabels;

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
          className="fixed overflow-y-auto rounded-[24px] border border-slate-200 bg-white p-5 shadow-2xl"
          style={{ top: position.top, left: position.left, width: position.width, maxHeight: 'calc(100vh - 16px)', zIndex: 110 }}
          data-time-picker-popover>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-[40px] font-bold leading-none tracking-tight text-slate-800">
              <button type="button" className={cx('rounded-xl px-2 py-1', part === 'hour' ? 'bg-orange-50 text-orange-700' : '')}
                onClick={() => setPart('hour')} aria-label="Pilih jam" data-time-hour-display>
                {pad(draftHour)}
              </button>
              <span className="text-slate-400">:</span>
              <button type="button" className={cx('rounded-xl px-2 py-1', part === 'minute' ? 'bg-orange-50 text-orange-700' : '')}
                onClick={() => setPart('minute')} aria-label="Pilih menit" data-time-minute-display>
                {pad(draftMinute)}
              </button>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-2 text-[12px] font-semibold text-orange-700">
              <PeriodIcon size={15} /> {period(draftHour)}
            </span>
          </div>
          <div className={cx('relative mx-auto mt-4 aspect-square w-full rounded-full bg-slate-100',
            part === 'minute' ? 'max-w-[368px]' : 'max-w-[340px]')}
            style={{ width: dialSize, height: dialSize }}
            onClick={part === 'minute' ? chooseMinuteFromPoint : undefined}
            onKeyDown={part === 'minute' ? event => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); stepMinute(1); }
              if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); stepMinute(-1); }
            } : undefined}
            role={part === 'minute' ? 'group' : undefined}
            tabIndex={part === 'minute' ? 0 : undefined}
            aria-label={part === 'minute' ? 'Pilih menit pada lingkaran' : undefined}
            data-time-clock-face>
            {part === 'minute' ? Array.from({ length: 60 }, (_, minute) => {
              const angle = minute * 6 - 90;
              const radians = angle * Math.PI / 180;
              const radius = dialSize * 0.455;
              const length = minute % 5 === 0 ? 16 : 9;
              return (
                <span key={minute} className={cx('absolute rounded-full', minute % 5 === 0 ? 'bg-slate-500' : 'bg-slate-400')}
                  style={{
                    left: dialCenter + Math.cos(radians) * radius,
                    top: dialCenter + Math.sin(radians) * radius,
                    width: minute % 5 === 0 ? 2 : 1,
                    height: length,
                    transform: `translate(-50%, -50%) rotate(${angle + 90}deg)`
                  }}
                  data-time-minute-tick={minute} />
              );
            }) : null}
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[2px] origin-left rounded-full bg-orange-500"
              style={{ width: handRadius, transform: `rotate(${handAngle}deg)` }} />
            {part === 'minute' ? (
              <span className="pointer-events-none absolute z-40 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-orange-600 text-[13px] font-bold text-white shadow-soft"
                style={minuteMarker} data-time-minute-marker>
                {pad(draftMinute)}
              </span>
            ) : null}
            <span className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-600" />
            {values.map(item => {
              const x = dialCenter + Math.cos(item.angle) * item.radius;
              const y = dialCenter + Math.sin(item.angle) * item.radius;
              const minuteDistance = Math.abs(draftMinute - item.value);
              const coveredByMinuteMarker = part === 'minute'
                && Math.min(minuteDistance, 60 - minuteDistance) <= 2;
              if (coveredByMinuteMarker) return null;
              const active = part === 'hour' && draftHour === item.value;
              return (
                <button key={item.value} type="button"
                  className={cx('absolute z-30 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[13px] font-semibold',
                    active ? 'bg-orange-600 text-white shadow-soft' : 'text-slate-700 hover:bg-white hover:text-orange-700')}
                  style={{ left: x, top: y }}
                  aria-label={part === 'hour' ? `Jam ${item.label}` : `Menit ${item.label}`}
                  aria-pressed={active}
                  onClick={event => {
                    event.stopPropagation();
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
            <div className="mt-4 flex items-center justify-center gap-2" data-time-minute-precision>
              <button type="button" className="grid h-10 min-w-10 place-items-center rounded-xl border border-orange-100 bg-orange-50 px-2 text-[13px] font-semibold text-orange-700 hover:bg-orange-100"
                onClick={() => stepMinute(-1)} aria-label="Kurangi satu menit" data-time-minute-step="-1">−1</button>
              <input type="number" min="0" max="59" step="1" inputMode="numeric"
                className="input !h-10 !w-[78px] text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                value={draftMinute} onChange={event => {
                  const parsed = Number(event.target.value);
                  if (event.target.value !== '' && Number.isInteger(parsed) && parsed >= 0 && parsed <= 59) setDraftMinute(parsed);
                }} aria-label="Menit tepat" data-time-minute-input />
              <button type="button" className="grid h-10 min-w-10 place-items-center rounded-xl border border-orange-100 bg-orange-50 px-2 text-[13px] font-semibold text-orange-700 hover:bg-orange-100"
                onClick={() => stepMinute(1)} aria-label="Tambah satu menit" data-time-minute-step="1">+1</button>
            </div>
          ) : <p className="mt-3 text-center text-[11px] text-slate-400">Pilih jam pada lingkaran luar atau dalam</p>}
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <button type="button" className="inline-flex items-center gap-1 text-[12px] font-semibold text-orange-700 hover:text-orange-800"
              onClick={() => {
                const current = new Date();
                setDraftHour(current.getHours());
                setDraftMinute(current.getMinutes());
                setPart('minute');
              }} data-time-now>
              Sekarang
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
