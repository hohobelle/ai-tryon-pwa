"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Point = { x: number; y: number };
type Stroke = { points: Point[]; brushSize: number; mode: "draw" | "erase" };

type Props = {
  imageDataUrl: string;
  onSubmit: (payload: { width: number; height: number; strokes: Stroke[]; previewImage: string }) => Promise<void> | void;
};

export function MaskEditor({ imageDataUrl, onSubmit }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drawingRef = useRef(false);

  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [current, setCurrent] = useState<Stroke | null>(null);
  const [mode, setMode] = useState<"draw" | "erase">("draw");
  const [brush, setBrush] = useState(26);
  const [submitting, setSubmitting] = useState(false);
  const [previewMaskOnly, setPreviewMaskOnly] = useState(false);

  const hasContent = useMemo(() => strokes.length > 0, [strokes]);

  const renderMaskLayer = (width: number, height: number, allStrokes: Stroke[]) => {
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = height;
    const ctx = layer.getContext("2d");
    if (!ctx) return layer;

    for (const stroke of allStrokes) {
      ctx.save();
      if (stroke.mode === "draw") {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = "#5f43f4";
        ctx.globalAlpha = 0.35;
      } else {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = stroke.brushSize;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < stroke.points.length; i += 1) {
        const p = stroke.points[i];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.restore();
    }
    return layer;
  };

  const redraw = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !img.naturalWidth || !img.naturalHeight) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!previewMaskOnly) {
      ctx.drawImage(img, 0, 0);
    }

    const all = current ? [...strokes, current] : strokes;
    const maskLayer = renderMaskLayer(canvas.width, canvas.height, all);
    ctx.drawImage(maskLayer, 0, 0);
  };

  const buildPreviewImage = (): string => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !img.naturalWidth || !img.naturalHeight) return imageDataUrl;

    const out = document.createElement("canvas");
    out.width = img.naturalWidth;
    out.height = img.naturalHeight;
    const ctx = out.getContext("2d");
    if (!ctx) return imageDataUrl;

    ctx.drawImage(img, 0, 0);
    const layer = renderMaskLayer(out.width, out.height, strokes.filter((s) => s.mode === "draw" || s.mode === "erase"));
    ctx.drawImage(layer, 0, 0);
    return out.toDataURL("image/png");
  };

  useEffect(() => {
    redraw();
  }, [strokes, current, imageDataUrl, previewMaskOnly]);

  const toPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setCurrent({ points: [toPoint(e)], brushSize: brush, mode });
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const p = toPoint(e);
    setCurrent((prev) => {
      if (!prev) return prev;
      return { ...prev, points: [...prev.points, p] };
    });
  };

  const onUp = () => {
    drawingRef.current = false;
    setCurrent((prev) => {
      if (!prev) return prev;
      setStrokes((old) => [...old, prev]);
      return null;
    });
  };

  return (
    <section className="rounded-2xl border border-[var(--edge)] bg-[var(--paper)] p-3">
      <h3 className="mb-2 text-sm font-semibold">手动涂抹遮罩（选择要替换的区域）</h3>

      <div className="mb-2 flex flex-wrap items-center gap-8">
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--muted)]">遮罩画笔</span>
          <button
            className={"rounded-full px-3 py-1 text-sm " + (mode === "draw" ? "bg-[var(--brand)] text-white" : "bg-white border border-[var(--edge)]")}
            onClick={() => setMode("draw")}
            type="button"
          >
            涂抹
          </button>
          <button
            className={"rounded-full px-3 py-1 text-sm " + (mode === "erase" ? "bg-[var(--brand)] text-white" : "bg-white border border-[var(--edge)]")}
            onClick={() => setMode("erase")}
            type="button"
          >
            橡皮
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--muted)]">遮罩手柄大小</span>
          <input type="range" min={8} max={160} value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
          <span className="text-xs text-[var(--muted)]">{brush}px</span>
        </div>

        <button className="rounded-full border border-[var(--edge)] bg-white px-3 py-1 text-sm" onClick={() => setStrokes((prev) => prev.slice(0, -1))} type="button">
          撤销
        </button>
        <button className="rounded-full border border-[var(--edge)] bg-white px-3 py-1 text-sm" onClick={() => { setStrokes([]); setCurrent(null); }} type="button">
          清空遮罩
        </button>

        <button
          className={"rounded-full border border-[var(--edge)] px-3 py-1 text-sm " + (previewMaskOnly ? "bg-[var(--brand)] text-white" : "bg-white")}
          onClick={() => setPreviewMaskOnly((v) => !v)}
          type="button"
        >
          {previewMaskOnly ? "显示原图" : "仅看遮罩"}
        </button>
      </div>

      <div className="overflow-auto rounded-xl border border-[var(--edge)] bg-white">
        <img alt="mask source" ref={imgRef} src={imageDataUrl} className="hidden" onLoad={redraw} />
        <canvas
          ref={canvasRef}
          className="h-auto w-full touch-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={onUp}
        />
      </div>

      <button
        type="button"
        disabled={!hasContent || submitting}
        className="mt-3 w-full rounded-xl bg-[var(--brand)] px-4 py-2 font-semibold text-white disabled:opacity-50"
        onClick={async () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          setSubmitting(true);
          try {
            await onSubmit({ width: canvas.width, height: canvas.height, strokes, previewImage: buildPreviewImage() });
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {submitting ? "处理中..." : "保存遮罩并出图"}
      </button>
    </section>
  );
}
