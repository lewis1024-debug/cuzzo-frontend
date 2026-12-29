import { useRef, useState } from 'react';

const SWIPE_THRESHOLD = 60;
const LONG_PRESS_MS = 450;

// Pointer events cover both touch swipes and mouse drags with one code path.
export function useBubbleGestures({ onSwipeRight, onSwipeLeft, onMenu }) {
  const gesture = useRef(null);
  const swiped = useRef(false);
  const [offset, setOffset] = useState(0);

  const finish = () => {
    window.clearTimeout(gesture.current?.timer);
    gesture.current = null;
    setOffset(0);
  };

  const onPointerDown = (event) => {
    swiped.current = false;
    if (event.button !== 0 || event.target.closest('[data-no-swipe]')) return;
    const { clientX, clientY, pointerId, pointerType } = event;
    gesture.current = { x: clientX, y: clientY, pointerId, pointerType, dragging: false, offset: 0 };
    if (pointerType !== 'mouse') {
      gesture.current.timer = window.setTimeout(() => {
        finish();
        swiped.current = true;
        navigator.vibrate?.(15);
        onMenu();
      }, LONG_PRESS_MS);
    }
  };

  const onPointerMove = (event) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        finish();
        return;
      }
      if (Math.abs(dx) < 10) return;
      current.dragging = true;
      window.clearTimeout(current.timer);
      event.currentTarget.setPointerCapture?.(event.pointerId);
      window.getSelection()?.removeAllRanges();
    }
    current.offset = Math.max(-90, Math.min(90, dx));
    setOffset(current.offset);
  };

  const onPointerUp = () => {
    const current = gesture.current;
    if (!current) return;
    if (current.dragging) {
      swiped.current = true;
      if (current.offset >= SWIPE_THRESHOLD) onSwipeRight();
      else if (current.offset <= -SWIPE_THRESHOLD) onSwipeLeft();
    }
    finish();
  };

  return {
    offset,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: finish,
      onContextMenu: (event) => {
        event.preventDefault();
        // Android fires this for a long press the timer has already handled.
        if (swiped.current) return;
        if (gesture.current?.pointerType && gesture.current.pointerType !== 'mouse') swiped.current = true;
        finish();
        onMenu();
      },
      // A drag or long press ends with a click that must not open images or links.
      onClickCapture: (event) => {
        if (!swiped.current) return;
        swiped.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
      onDragStart: (event) => event.preventDefault()
    }
  };
}
