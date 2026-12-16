import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Download } from 'lucide-react';

export default function ExportMenu({ items, label = 'Export', 'data-export-menu': dataAttribute = '' }) {
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = event => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') setOpen(false);
    };
    const reposition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(210, window.innerWidth - 24);
      const height = items.length * 38 + 16;
      const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
      let top = rect.bottom + 6;
      if (top + height > window.innerHeight && rect.top > height) top = rect.top - height - 6;
      setPosition({ top: Math.max(8, top), left, width });
    };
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
  }, [open, items.length]);

  return (
    <div ref={rootRef} className="relative">
      <button ref={triggerRef} type="button" className="btn-ghost btn-sm" aria-haspopup="menu"
        aria-expanded={open} aria-controls={menuId}
        onClick={() => {
          if (open) setOpen(false);
          else {
            const rect = triggerRef.current?.getBoundingClientRect();
            if (rect) {
              const width = Math.min(210, window.innerWidth - 24);
              const height = items.length * 38 + 16;
              const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
              let top = rect.bottom + 6;
              if (top + height > window.innerHeight && rect.top > height) top = rect.top - height - 6;
              setPosition({ top: Math.max(8, top), left, width });
            }
            setOpen(true);
          }
        }} data-export-trigger={dataAttribute || undefined}>
        <Download size={14} /> {label} <ChevronDown size={14} className="text-slate-400" />
      </button>
      {open && position ? createPortal(
        <div ref={menuRef} id={menuId} className="fixed overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          style={{ top: position.top, left: position.left, width: position.width, zIndex: 120 }}
          role="menu" data-export-options>
          {items.map(item => {
            const Icon = item.icon;
            const className = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[12.5px] font-semibold text-slate-700 transition-colors hover:bg-orange-50 hover:text-orange-700';
            const content = <>{Icon ? <Icon size={15} /> : null}{item.label}</>;
            return item.href ? (
              <a key={item.key} href={item.href} className={className} role="menuitem"
                target={item.target} rel={item.rel} download={item.download} {...item.attributes}>
                {content}
              </a>
            ) : (
              <button key={item.key} type="button" className={className} role="menuitem"
                onClick={() => { setOpen(false); item.onSelect?.(); }} {...item.attributes}>
                {content}
              </button>
            );
          })}
        </div>,
        document.body
      ) : null}
    </div>
  );
}
