"use client";

import { useEffect, useRef, useState } from "react";
import {
  canvasesToPdfFile,
  defaultQuad,
  detectDocument,
  enhanceCanvas,
  loadImageToCanvas,
  rotateCanvas,
  warpDocument,
  type Quad,
  type ScanMode,
} from "@/lib/scan";
import { Plus, RotateCw } from "lucide-react";

type Stage =
  | { kind: "loading" }
  | { kind: "adjust" }
  | { kind: "processing" }
  | { kind: "preview" }
  | { kind: "error"; message: string };

const CORNER_LABELS = ["arriba izquierda", "arriba derecha", "abajo derecha", "abajo izquierda"];

/**
 * Escáner de documentos: detecta el papel, deja ajustar las 4 esquinas con el dedo,
 * endereza la perspectiva, mejora el contraste y entrega un PDF.
 */
export function DocumentScanner({
  file,
  onDone,
  onUseOriginal,
  onRetake,
  onCancel,
}: {
  file: File;
  onDone: (pdf: File) => void;
  onUseOriginal: () => void;
  /** Descarta esta foto y vuelve a abrir la cámara. */
  onRetake: () => void;
  onCancel: () => void;
}) {
  // Foto que se está escaneando ahora (cambia al añadir otra página) y páginas ya terminadas.
  const [current, setCurrent] = useState<File>(file);
  const [pages, setPages] = useState<HTMLCanvasElement[]>([]);
  const nextPhotoRef = useRef<HTMLInputElement | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: "loading" });
  const [quad, setQuad] = useState<Quad | null>(null);
  const [mode, setMode] = useState<ScanMode>("bn");
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [detected, setDetected] = useState(true);

  const sourceRef = useRef<HTMLCanvasElement | null>(null);
  const warpedRef = useRef<HTMLCanvasElement | null>(null);
  const finalRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<number | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);

  // Encaja la foto en el espacio disponible sin deformarla (las esquinas dependen de ello).
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const fit = () => {
      const aw = el.clientWidth;
      const ah = el.clientHeight;
      if (!aw || !ah) return;
      const scale = Math.min(aw / size.w, ah / size.h);
      setBox({ width: Math.floor(size.w * scale), height: Math.floor(size.h * scale) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [size]);

  // 1. Cargar la foto y detectar el documento.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const canvas = await loadImageToCanvas(current);
        if (cancelled) return;
        sourceRef.current = canvas;
        setSize({ w: canvas.width, h: canvas.height });
        setImageUrl(canvas.toDataURL("image/jpeg", 0.8));
        const found = detectDocument(canvas);
        setDetected(Boolean(found));
        setQuad(found ?? defaultQuad(canvas.width, canvas.height));
        setStage({ kind: "adjust" });
      } catch {
        if (!cancelled) setStage({ kind: "error", message: "No se ha podido abrir la foto." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [current]);

  // Evita que la página de debajo se desplace mientras el escáner está abierto.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  function toImagePoint(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    return {
      x: Math.min(Math.max(((clientX - r.left) / r.width) * size.w, 0), size.w),
      y: Math.min(Math.max(((clientY - r.top) / r.height) * size.h, 0), size.h),
    };
  }

  function onPointerDown(index: number, e: React.PointerEvent) {
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    dragRef.current = index;
  }

  function onPointerMove(e: React.PointerEvent) {
    const index = dragRef.current;
    if (index === null || !quad) return;
    const p = toImagePoint(e.clientX, e.clientY);
    if (!p) return;
    const next = [...quad] as Quad;
    next[index] = p;
    setQuad(next);
  }

  function render(nextMode: ScanMode) {
    const warped = warpedRef.current;
    if (!warped) return;
    const final = enhanceCanvas(warped, nextMode);
    finalRef.current = final;
    setPreviewUrl(final.toDataURL("image/jpeg", 0.85));
  }

  function scan() {
    if (!sourceRef.current || !quad) return;
    setStage({ kind: "processing" });
    // Dejamos pintar el "Procesando…" antes del cálculo pesado.
    setTimeout(() => {
      try {
        warpedRef.current = warpDocument(sourceRef.current!, quad);
        render(mode);
        setStage({ kind: "preview" });
      } catch {
        setStage({ kind: "error", message: "No se ha podido procesar el documento." });
      }
    }, 30);
  }

  /** Gira la foto 90° (para fotos hechas de lado) y vuelve a buscar los bordes. */
  function rotateSource() {
    const src = sourceRef.current;
    if (!src) return;
    const rotated = rotateCanvas(src, 1);
    sourceRef.current = rotated;
    setSize({ w: rotated.width, h: rotated.height });
    setImageUrl(rotated.toDataURL("image/jpeg", 0.8));
    const found = detectDocument(rotated);
    setDetected(Boolean(found));
    setQuad(found ?? defaultQuad(rotated.width, rotated.height));
  }

  /** Gira el resultado ya escaneado 90°. */
  function rotateResult() {
    const warped = warpedRef.current;
    if (!warped) return;
    warpedRef.current = rotateCanvas(warped, 1);
    render(mode);
  }

  /** Pide la foto de la página siguiente. La actual solo se guarda cuando llega la nueva foto. */
  function addPage() {
    nextPhotoRef.current?.click();
  }

  function onNextPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!f || !finalRef.current) return; // canceló la cámara: se queda como estaba
    setPages((prev) => [...prev, finalRef.current!]);
    setQuad(null);
    setImageUrl(null);
    setPreviewUrl(null);
    setStage({ kind: "loading" });
    setCurrent(f);
  }

  async function finish() {
    if (!finalRef.current) return;
    setStage({ kind: "processing" });
    try {
      const base = (file.name.replace(/\.[^.]+$/, "") || "factura").slice(0, 60);
      onDone(await canvasesToPdfFile([...pages, finalRef.current], `${base}-escaneada`));
    } catch {
      setStage({ kind: "error", message: "No se ha podido crear el PDF." });
    }
  }

  const handleR = Math.max(size.w, size.h) * 0.035;
  const btn = "min-h-12 flex-1 rounded-lg px-4 text-base font-semibold active:scale-[0.98] disabled:opacity-50";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escanear documento"
      className="fixed inset-0 z-50 m-0 flex flex-col bg-gray-950 text-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <button type="button" onClick={onCancel} className="min-h-11 shrink-0 whitespace-nowrap rounded-xl px-2 text-sm font-medium text-gray-300">
          Cancelar
        </button>
        <p className="min-w-0 truncate px-1 font-semibold">{pages.length ? `Página ${pages.length + 1}` : "Escanear"}</p>
        <button type="button" onClick={onUseOriginal} className="min-h-11 shrink-0 whitespace-nowrap rounded-xl px-2 text-sm font-medium text-gray-300">
          Usar original
        </button>
      </div>

      <input
        ref={nextPhotoRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onNextPhoto}
      />

      <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-center px-4">
        {stage.kind === "loading" && <p className="text-gray-300">Buscando el documento…</p>}
        {stage.kind === "error" && <p className="text-red-300">{stage.message}</p>}

        {(stage.kind === "adjust" || (stage.kind === "processing" && !previewUrl)) && imageUrl && quad && box && (
          <div className="relative shrink-0" style={{ width: box.width, height: box.height }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt="Foto de la factura" className="absolute inset-0 h-full w-full select-none" draggable={false} />
            <svg
              ref={svgRef}
              viewBox={`0 0 ${size.w} ${size.h}`}
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full touch-none"
              onPointerMove={onPointerMove}
              onPointerUp={() => (dragRef.current = null)}
              onPointerCancel={() => (dragRef.current = null)}
            >
              <polygon
                points={quad.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="rgba(31,138,107,0.25)"
                stroke="#34d399"
                strokeWidth={handleR * 0.25}
              />
              {quad.map((p, i) => (
                <g key={i} onPointerDown={(e) => onPointerDown(i, e)} className="cursor-grab" aria-label={`Esquina ${CORNER_LABELS[i]}`}>
                  {/* Zona de toque más grande que el círculo visible: el dedo no tiene que acertar justo. */}
                  <circle cx={p.x} cy={p.y} r={handleR * 2.6} fill="transparent" />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={handleR}
                    fill="rgba(255,255,255,0.9)"
                    stroke="#1f8a6b"
                    strokeWidth={handleR * 0.25}
                  />
                </g>
              ))}
            </svg>
          </div>
        )}

        {(stage.kind === "preview" || (stage.kind === "processing" && previewUrl)) && previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="Documento escaneado" className="max-h-full max-w-full rounded-lg bg-white object-contain" />
        )}
      </div>

      <div className="space-y-3 px-4 py-4">
        {stage.kind === "adjust" && (
          <>
            <p className="text-center text-sm text-gray-300">
              {detected
                ? "Comprueba que las esquinas coinciden con la factura. Puedes moverlas con el dedo."
                : "No se ven bien los bordes: arrastra las 4 esquinas hasta las de la factura."}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={rotateSource} className={`${btn} flex-none bg-white/10 px-4 text-white`} aria-label="Girar la foto 90 grados">
                <RotateCw size={20} aria-hidden className="mx-auto" />
              </button>
              <button type="button" onClick={onRetake} className={`${btn} flex-none whitespace-nowrap bg-white/10 px-3 text-sm text-white`}>
                Repetir foto
              </button>
              <button type="button" onClick={scan} className={`${btn} min-w-0 bg-brand-600 px-2 text-white`}>
                Escanear
              </button>
            </div>
          </>
        )}

        {stage.kind === "processing" && <p className="text-center text-sm text-gray-300">Procesando…</p>}

        {stage.kind === "preview" && (
          <>
            <div className="flex justify-center gap-2" role="group" aria-label="Modo de color">
              {(["bn", "color"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    render(m);
                  }}
                  className={`rounded-full px-4 py-2 text-sm font-semibold ${
                    mode === m ? "bg-white text-gray-900" : "bg-white/10 text-white"
                  }`}
                >
                  {m === "bn" ? "Blanco y negro" : "Color"}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewUrl(null);
                  setStage({ kind: "adjust" });
                }}
                className={`${btn} bg-white/10 px-2 text-sm text-white`}
              >
                Ajustar esquinas
              </button>
              <button type="button" onClick={rotateResult} className={`${btn} flex-none bg-white/10 px-4 text-white`} aria-label="Girar el resultado 90 grados">
                <RotateCw size={20} aria-hidden className="mx-auto" />
              </button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={addPage} className={`${btn} bg-white/10 px-2 text-sm text-white`}>
                <Plus size={18} aria-hidden className="mr-1 inline align-text-bottom" />Otra página
              </button>
              <button type="button" onClick={finish} className={`${btn} whitespace-nowrap bg-brand-600 px-2 text-white`}>
                {pages.length ? `Usar ${pages.length + 1} págs.` : "Usar (PDF)"}
              </button>
            </div>
          </>
        )}

        {stage.kind === "error" && (
          <div className="flex gap-3">
            <button type="button" onClick={onUseOriginal} className={`${btn} bg-white/10 text-white`}>
              Usar foto tal cual
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
