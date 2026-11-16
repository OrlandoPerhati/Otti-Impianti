import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DesktopPhotoCanvasProps } from './DesktopPhotoCanvas';

type Point = { x: number; y: number };

export default function DesktopPhotoCanvas({ uri, label, zoom, onZoom, onLoad, onError }: DesktopPhotoCanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [natural, setNatural] = useState({ width: 1, height: 1 });
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const current = useRef({ zoom, x: 0, y: 0 });
  const fit = Math.min(size.width / natural.width, size.height / natural.height);
  const imageWidth = natural.width * fit;
  const imageHeight = natural.height * fit;

  function commit(nextZoom: number, point: Point) {
    const maxX = Math.max(0, (imageWidth * nextZoom - size.width) / 2);
    const maxY = Math.max(0, (imageHeight * nextZoom - size.height) / 2);
    const next = { x: Math.max(-maxX, Math.min(maxX, point.x)), y: Math.max(-maxY, Math.min(maxY, point.y)) };
    current.current = { zoom: nextZoom, ...next };
    setPan(next);
  }

  function zoomAt(value: number, point: Point = { x: 0, y: 0 }) {
    const nextZoom = Math.max(1, Math.min(4, value));
    const before = current.current;
    const ratio = nextZoom / before.zoom;
    commit(nextZoom, {
      x: point.x - (point.x - before.x) * ratio,
      y: point.y - (point.y - before.y) * ratio
    });
    onZoom(nextZoom);
  }

  useLayoutEffect(() => {
    // Toolbar changes zoom around the centre; wheel zoom already updated the ref.
    const before = current.current;
    const ratio = zoom / before.zoom;
    commit(zoom, { x: before.x * ratio, y: before.y * ratio });
  }, [zoom, imageWidth, imageHeight, size.width, size.height]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height) setSize({ width: rect.width, height: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const wheelHandler = useRef<(event: WheelEvent) => void>(() => {});
  wheelHandler.current = (event) => {
    event.preventDefault();
    const rect = container.current?.getBoundingClientRect();
    if (!rect) return;
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
    const factor = Math.exp(-Math.max(-500, Math.min(500, pixels)) * 0.002);
    zoomAt(current.current.zoom * factor, { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 });
  };
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => wheelHandler.current(event);
    // A non-passive native listener keeps the wheel inside the photo viewer.
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);

  function stopDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return <div ref={container} aria-label={label} style={{ position: 'absolute', inset: 0, overflow: 'hidden', userSelect: 'none', touchAction: 'none', cursor: zoom > 1 ? dragging ? 'grabbing' : 'grab' : 'zoom-in' }}
    onDoubleClick={() => zoomAt(current.current.zoom > 1 ? 1 : 2)}
    onPointerDown={(event) => {
      if (event.button !== 0 || !event.isPrimary || current.current.zoom <= 1) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      setDragging(true);
    }}
    onPointerMove={(event) => {
      const previous = drag.current;
      if (!previous || previous.id !== event.pointerId) return;
      commit(current.current.zoom, { x: current.current.x + event.clientX - previous.x, y: current.current.y + event.clientY - previous.y });
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }}
    onPointerUp={stopDrag} onPointerCancel={stopDrag}
    onLostPointerCapture={() => { drag.current = null; setDragging(false); }}>
    <img src={uri} alt={label} draggable={false}
      onLoad={(event) => {
        setNatural({ width: event.currentTarget.naturalWidth || 1, height: event.currentTarget.naturalHeight || 1 });
        onLoad();
      }}
      onError={onError}
      style={{ position: 'absolute', left: '50%', top: '50%', width: imageWidth, height: imageHeight, maxWidth: 'none', pointerEvents: 'none', transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center' }} />
  </div>;
}
