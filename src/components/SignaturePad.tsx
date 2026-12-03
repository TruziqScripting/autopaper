import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface SignaturePadProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
}

const INK = '#1c1915';

function cropToInk(source: HTMLCanvasElement): string {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';
  const { width, height } = source;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] <= 12) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return '';
  const pad = Math.round(Math.min(width, height) * 0.04) + 6;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const scale = Math.min(1, 900 / cropW);
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(cropW * scale));
  out.height = Math.max(1, Math.round(cropH * scale));
  const outCtx = out.getContext('2d');
  if (!outCtx) return '';
  outCtx.imageSmoothingEnabled = true;
  outCtx.drawImage(source, minX, minY, cropW, cropH, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

export function SignaturePad({ value, onChange, label }: SignaturePadProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef({ x: 0, y: 0 });
  const valueRef = useRef(value);
  valueRef.current = value;
  const [draft, setDraft] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const paint = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(wrap.clientWidth));
      const height = 148;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      const current = valueRef.current;
      if (!current) return;
      const image = new Image();
      image.onload = () => {
        if (valueRef.current !== current) return;
        const fit = Math.min(width / image.width, height / image.height);
        const w = image.width * fit;
        const h = image.height * fit;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
      };
      image.src = current;
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [value]);

  function pen() {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    return ctx;
  }

  function localPoint(event: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  return (
    <div className="sign-pad">
      <div ref={wrapRef} className={value || draft ? 'sign-surface' : 'sign-surface is-empty'}>
        <canvas
          ref={canvasRef}
          aria-label={label}
          onPointerDown={(event) => {
            const ctx = pen();
            if (!ctx) return;
            event.preventDefault();
            const point = localPoint(event);
            drawing.current = true;
            setDraft(true);
            last.current = point;
            event.currentTarget.setPointerCapture(event.pointerId);
            ctx.beginPath();
            ctx.moveTo(point.x, point.y);
            ctx.lineTo(point.x + 0.2, point.y + 0.2);
            ctx.stroke();
          }}
          onPointerMove={(event) => {
            if (!drawing.current) return;
            const ctx = pen();
            if (!ctx) return;
            const point = localPoint(event);
            ctx.beginPath();
            ctx.moveTo(last.current.x, last.current.y);
            ctx.lineTo(point.x, point.y);
            ctx.stroke();
            last.current = point;
          }}
          onPointerUp={() => {
            if (!drawing.current) return;
            drawing.current = false;
            const canvas = canvasRef.current;
            if (!canvas) return;
            const next = cropToInk(canvas);
            setDraft(Boolean(next));
            onChange(next);
          }}
          onPointerCancel={() => {
            drawing.current = false;
          }}
        />
      </div>
      <div className="sign-actions">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setDraft(false);
            onChange('');
          }}
        >
          Wissen
        </button>
      </div>
    </div>
  );
}
