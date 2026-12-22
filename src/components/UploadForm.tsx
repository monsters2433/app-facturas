"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CircleCheck, Paperclip } from "lucide-react";
import { ConfirmDialog } from "./ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import { requireSupabaseEnv } from "@/lib/env";
import { notifyUpload, syncInvoice } from "@/app/actions";
import { formatBytes, formatDate, parseAmount, sanitizeFileName, TIME_ZONE } from "@/lib/format";
import { sha256Hex } from "@/lib/hash";
import { maybeCompressImage } from "@/lib/image";
import { BUCKET, MAX_FILE_BYTES } from "@/lib/types";

// El escáner solo se descarga cuando se usa la cámara.
const DocumentScanner = dynamic(() => import("./DocumentScanner").then((m) => m.DocumentScanner), {
  ssr: false,
});

type Status =
  | { kind: "idle" }
  | { kind: "working"; label: string; progress: number | null }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

function todayInSpain(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isAllowed(file: File): boolean {
  // La misma lista que admite el almacenamiento (ver la migración 20261222).
  if (file.type) return /^(application\/pdf|image\/(jpeg|png|webp|gif|heic|heif))$/.test(file.type);
  // Algunos móviles no informan del tipo: miramos la extensión.
  return /\.(pdf|jpe?g|png|gif|heic|heif|webp)$/i.test(file.name);
}

function guessMime(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  const map: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    heic: "image/heic",
    heif: "image/heif",
    webp: "image/webp",
  };
  return (ext && map[ext]) || "application/octet-stream";
}

/** Sube el archivo directamente a Supabase Storage mostrando el progreso. */
function uploadWithProgress(
  path: string,
  file: Blob,
  contentType: string,
  accessToken: string,
  onProgress: (pct: number) => void,
): Promise<void> {
  const { url, key } = requireSupabaseEnv();
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${url}/storage/v1/object/${BUCKET}/${encodedPath}`);
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.setRequestHeader("apikey", key);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let detail = "";
      try {
        detail = JSON.parse(xhr.responseText)?.message ?? "";
      } catch {
        /* sin detalle */
      }
      reject(new Error(`Error al subir el archivo (${xhr.status}${detail ? `: ${detail}` : ""}).`));
    };
    xhr.onerror = () => reject(new Error("Sin conexión. Revisa la cobertura e inténtalo de nuevo."));
    xhr.send(file);
  });
}

export function UploadForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState<File | null>(null);
  const [date, setDate] = useState(todayInSpain);
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [reading, setReading] = useState<{ kind: "idle" | "reading" | "found" | "none"; label?: string }>({
    kind: "idle",
  });
  // Si el usuario ya ha escrito la fecha o el importe, la lectura automática no los toca.
  const dateTouched = useRef(false);
  const amountTouched = useRef(false);
  const readId = useRef(0);

  const busy = status.kind === "working";
  // Aviso de archivo duplicado: se espera la respuesta antes de seguir subiendo.
  const [duplicate, setDuplicate] = useState<{ message: string; answer: (ok: boolean) => void } | null>(null);

  /** Mejora 8: elige el archivo y, en segundo plano, intenta leer fecha e importe. */
  const chooseFile = useCallback((f: File) => {
    setFile(f);
    setStatus({ kind: "idle" });
    const id = ++readId.current;
    setReading({ kind: "reading", label: "Leyendo la factura…" });
    import("@/lib/ocr")
      .then(({ readInvoiceFile }) =>
        readInvoiceFile(f, (label) => {
          if (readId.current === id) setReading({ kind: "reading", label });
        }),
      )
      .then((guess) => {
        if (readId.current !== id) return;
        let found = false;
        // La fecha no se toma del documento: siempre es la de hoy (se puede cambiar a mano).
        if (guess.amount !== null && !amountTouched.current) {
          setAmount(guess.amount.toFixed(2).replace(".", ","));
          found = true;
        }
        setReading({ kind: found ? "found" : "none" });
      })
      .catch(() => {
        if (readId.current === id) setReading({ kind: "none" });
      });
  }, []);

  // Mejora 7: archivo recibido desde "Compartir" en Android (lo guardó el service worker).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get("compartido");
    if (shared === null) return;
    params.delete("compartido");
    const clean = `${window.location.pathname}${params.size ? `?${params}` : ""}`;
    window.history.replaceState(null, "", clean);
    (async () => {
      if (shared !== "1" || !("caches" in window)) {
        setStatus({ kind: "error", message: "No ha llegado el archivo compartido. Vuelve a compartirlo o elígelo aquí." });
        return;
      }
      const cache = await caches.open("compartido");
      const res = await cache.match("/compartido/factura");
      await cache.delete("/compartido/factura");
      if (!res) return;
      const blob = await res.blob();
      const name = decodeURIComponent(res.headers.get("x-file-name") ?? "factura");
      const f = new File([blob], name, { type: blob.type });
      if (!isAllowed(f)) {
        setStatus({ kind: "error", message: "Solo se admiten PDF y fotos (JPG, PNG, WEBP, GIF o HEIC)." });
        return;
      }
      chooseFile(f);
    })().catch(() => undefined);
  }, [chooseFile]);

  /** Foto de la cámara: se abre el escáner (recorte, enderezado y PDF). */
  function onPhotoTaken(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!f) return;
    setStatus({ kind: "idle" });
    setScanning(f);
  }

  function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    e.target.value = ""; // permite volver a elegir el mismo archivo
    if (!f) return;
    if (!isAllowed(f)) {
      setStatus({ kind: "error", message: "Solo se admiten PDF y fotos (JPG, PNG, WEBP, GIF o HEIC)." });
      return;
    }
    chooseFile(f);
  }

  function reset() {
    readId.current++;
    setReading({ kind: "idle" });
    dateTouched.current = false;
    amountTouched.current = false;
    setFile(null);
    setConcept("");
    setAmount("");
    setDate(todayInSpain());
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file || busy) return;

    const parsedAmount = parseAmount(amount);
    if (Number.isNaN(parsedAmount)) {
      setStatus({ kind: "error", message: "El importe no es válido. Ejemplo: 125,50" });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setStatus({ kind: "error", message: "La fecha no es válida." });
      return;
    }

    const supabase = createClient();
    let uploadedPath: string | null = null;

    try {
      setStatus({ kind: "working", label: "Preparando…", progress: null });

      // Mejora 10: avisar si este mismo archivo ya se subió antes.
      const fileHash = await sha256Hex(file);
      if (fileHash) {
        const { data: dup } = await supabase
          .from("invoices")
          .select("invoice_date, concept, file_name")
          .eq("file_hash", fileHash)
          .limit(1)
          .maybeSingle();
        if (dup) {
          const ok = await new Promise<boolean>((answer) =>
            setDuplicate({
              message: `Este archivo ya se subió (${formatDate(dup.invoice_date)} · ${dup.concept || dup.file_name}).`,
              answer,
            }),
          );
          setDuplicate(null);
          if (!ok) {
            setStatus({ kind: "idle" });
            return;
          }
        }
      }

      const toUpload = await maybeCompressImage(file);

      if (toUpload.size > MAX_FILE_BYTES) {
        setStatus({
          kind: "error",
          message: `El archivo ocupa ${formatBytes(toUpload.size)}. El máximo es 20 MB.`,
        });
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setStatus({ kind: "error", message: "Tu sesión ha caducado. Vuelve a entrar." });
        router.push("/login");
        return;
      }

      const [yyyy, mm] = date.split("-");
      const path = `${yyyy}/${mm}/${crypto.randomUUID()}-${sanitizeFileName(toUpload.name)}`;
      const mime = guessMime(toUpload);

      setStatus({ kind: "working", label: "Subiendo…", progress: 0 });
      await uploadWithProgress(path, toUpload, mime, session.access_token, (pct) =>
        setStatus({ kind: "working", label: "Subiendo…", progress: pct }),
      );
      uploadedPath = path;

      setStatus({ kind: "working", label: "Guardando…", progress: 100 });
      const { data: inserted, error } = await supabase.from("invoices").insert({
        file_path: path,
        file_name: toUpload.name.slice(0, 200),
        mime_type: mime,
        size_bytes: toUpload.size,
        invoice_date: date,
        concept: concept.trim() || null,
        amount: parsedAmount,
        file_hash: fileHash,
      }).select("id").single();
      if (error) throw new Error("No se ha podido guardar la factura en la base de datos.");
      // Aviso por email a los demás usuarios (si falla, la factura ya está subida).
      if (inserted?.id) notifyUpload(inserted.id).catch(() => undefined);
      // Copia en Dropbox y en la bandeja de Holded (si falla, se puede reintentar desde la lista).
      if (inserted?.id) {
        syncInvoice(inserted.id)
          .then(() => router.refresh())
          .catch(() => undefined);
      }

      uploadedPath = null;
      reset();
      formRef.current?.reset();
      setStatus({ kind: "success", message: "Factura subida correctamente." });
      router.refresh();
    } catch (err) {
      if (uploadedPath) {
        // Limpieza: si la fila no se guardó, borramos el archivo subido.
        await supabase.storage.from(BUCKET).remove([uploadedPath]).catch(() => undefined);
      }
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Ha ocurrido un error inesperado.",
      });
    }
  }

  const bigBtn = "flex min-h-14 items-center justify-center gap-2 rounded-lg px-3 font-semibold";

  return (
    <section className="space-y-4">
      {scanning && (
        <DocumentScanner
          file={scanning}
          onDone={(pdf) => {
            chooseFile(pdf);
            setScanning(null);
          }}
          onUseOriginal={() => {
            chooseFile(scanning);
            setScanning(null);
          }}
          onRetake={() => {
            setScanning(null);
            cameraRef.current?.click();
          }}
          onCancel={() => setScanning(null)}
        />
      )}
      {duplicate && (
        <ConfirmDialog
          title="Factura repetida"
          message={duplicate.message}
          confirmLabel="Subir igual"
          cancelLabel="No subir"
          onConfirm={() => duplicate.answer(true)}
          onCancel={() => duplicate.answer(false)}
        />
      )}
      <h1 className="text-xl font-semibold">Subir factura</h1>

      <form ref={formRef} onSubmit={onSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4">
        {/* Dos entradas: una abre directamente la cámara, la otra la galería / archivos. */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={onPhotoTaken}
        />
        <input
          ref={pickerRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
          className="hidden"
          onChange={onFileChosen}
        />

        {file ? (
          <div className="flex items-center gap-3 rounded-lg bg-brand-50 p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{file.name}</p>
              <p className="text-sm text-gray-600">{formatBytes(file.size)}</p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                readId.current++;
                setReading({ kind: "idle" });
                setFile(null);
              }}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-gray-700 active:bg-white disabled:opacity-50"
            >
              Cambiar
            </button>
          </div>
        ) : (
          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className={`${bigBtn} bg-brand-600 text-white active:bg-brand-700`}
            >
              <Camera size={22} aria-hidden />
              Escanear factura
            </button>
            <button
              type="button"
              onClick={() => pickerRef.current?.click()}
              className={`${bigBtn} border border-gray-300 bg-white text-ink active:bg-gray-100`}
            >
              <Paperclip size={20} aria-hidden />
              Elegir PDF o imagen
            </button>
          </div>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="fecha" className="block text-sm font-medium text-gray-700">
              Fecha
            </label>
            <input
              id="fecha"
              type="date"
              required
              value={date}
              onChange={(e) => {
                dateTouched.current = true;
                setDate(e.target.value);
              }}
              className="block h-12 w-full rounded-lg border border-gray-300 bg-white px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="importe" className="block text-sm font-medium text-gray-700">
              Importe (€)
            </label>
            <input
              id="importe"
              type="text"
              inputMode="decimal"
              placeholder="Opcional"
              value={amount}
              onChange={(e) => {
                amountTouched.current = true;
                setAmount(e.target.value);
              }}
              className="block h-12 w-full rounded-lg border border-gray-300 px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="concepto" className="block text-sm font-medium text-gray-700">
            Concepto <span className="font-normal text-gray-600">(opcional)</span>
          </label>
          <input
            id="concepto"
            type="text"
            maxLength={200}
            placeholder="Ej.: Gasolina, material, comida…"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            className="block h-12 w-full rounded-lg border border-gray-300 px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        {file && reading.kind === "reading" && (
          <p aria-live="polite" className="animate-pulse text-sm text-gray-500">
            {reading.label ?? "Leyendo la factura…"} Puedes seguir rellenando.
          </p>
        )}
        {file && reading.kind === "found" && (
          <p aria-live="polite" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Importe leído de la factura. Compruébalo antes de subir.
          </p>
        )}
        {file && reading.kind === "none" && (
          <p aria-live="polite" className="text-sm text-gray-500">
            No se ha podido leer el importe. Puedes escribirlo a mano.
          </p>
        )}

        {status.kind === "working" && (
          <div className="space-y-1.5" aria-live="polite">
            <div className="flex justify-between text-sm text-gray-600">
              <span>{status.label}</span>
              {status.progress !== null && <span>{status.progress}%</span>}
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className={`h-full rounded-full bg-brand-500 transition-all ${status.progress === null ? "w-1/3 animate-pulse" : ""}`}
                style={status.progress !== null ? { width: `${status.progress}%` } : undefined}
              />
            </div>
          </div>
        )}
        {status.kind === "success" && (
          <p role="status" className="rounded-lg bg-brand-50 p-3 text-sm font-medium text-brand-700">
            <CircleCheck size={18} aria-hidden className="mr-1.5 inline align-text-bottom" />
            {status.message}
          </p>
        )}
        {status.kind === "error" && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {status.message}
          </p>
        )}

        {file && (
          <button
            type="submit"
            disabled={!file || busy}
            className="min-h-14 w-full rounded-lg bg-brand-600 px-4 text-lg font-semibold text-white active:bg-brand-700 disabled:bg-gray-300"
          >
            {busy ? "Subiendo…" : "Subir factura"}
          </button>
        )}
        <p className="text-center text-xs text-gray-600">PDF o imagen, máximo 20 MB.</p>
      </form>
    </section>
  );
}
