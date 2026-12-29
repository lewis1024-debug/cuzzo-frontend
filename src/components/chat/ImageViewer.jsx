import { useEffect, useRef, useState } from 'react';
import { CornerUpRight, Download, Minus, Plus, X } from 'lucide-react';

const clamp = (value) => Math.min(4, Math.max(1, value));

export default function ImageViewer({ src, onClose, onDownload, onForward }) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map());
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const zoom = (next) => setView((current) => {
    const scale = clamp(typeof next === 'function' ? next(current.scale) : next);
    return scale === 1 ? { scale, x: 0, y: 0 } : { ...current, scale };
  });

  const onPointerDown = (event) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };

  const onPointerMove = (event) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, next);
    if (other) {
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(next.x - other.x, next.y - other.y);
      if (before > 0) zoom((scale) => scale * (after / before));
      return;
    }
    setView((current) => (current.scale === 1
      ? current
      : { ...current, x: current.x + next.x - previous.x, y: current.y + next.y - previous.y }));
  };

  const release = (event) => pointers.current.delete(event.pointerId);

  return (
    <div className="image-viewer" role="dialog" aria-modal="true" aria-label="Photo">
      <header>
        <button type="button" onClick={onClose} aria-label="Close photo"><X size={20} aria-hidden="true" /></button>
        <span />
        <button type="button" onClick={() => zoom((scale) => scale - 0.5)} aria-label="Zoom out"><Minus size={20} aria-hidden="true" /></button>
        <button type="button" onClick={() => zoom((scale) => scale + 0.5)} aria-label="Zoom in"><Plus size={20} aria-hidden="true" /></button>
        <button type="button" onClick={onDownload} aria-label="Download photo"><Download size={20} aria-hidden="true" /></button>
        <button type="button" onClick={onForward} aria-label="Forward photo"><CornerUpRight size={20} aria-hidden="true" /></button>
      </header>
      <div
        className="image-viewer-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onDoubleClick={() => zoom((scale) => (scale > 1 ? 1 : 2.5))}
        onWheel={(event) => zoom((scale) => scale - event.deltaY / 500)}
      >
        <img
          src={src}
          alt="Shared in chat"
          draggable="false"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        />
      </div>
    </div>
  );
}
