"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { requireSupabaseEnv } from "@/lib/env";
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
  if (file.type === "application/pdf" || file.type.startsWith("image/")) return true;
  // Algunos móviles no informan del tipo: miramos la extensión.
  return /\.(pdf|jpe?g|png|heic|heif|webp)$/i.test(file.name);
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

  const busy = status.kind === "working";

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
      setStatus({ kind: "error", message: "Solo se admiten PDF o imágenes." });
      return;
    }
    setFile(f);
    setStatus({ kind: "idle" });
  }

  function reset() {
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
        if (
          dup &&
          !window.confirm(
            `Este archivo ya se subió (${formatDate(dup.invoice_date)} · ${dup.concept || dup.file_name}). ¿Subirlo igualmente?`,
          )
        ) {
          setStatus({ kind: "idle" });
          return;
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
      const { error } = await supabase.from("invoices").insert({
        file_path: path,
        file_name: toUpload.name.slice(0, 200),
        mime_type: mime,
        size_bytes: toUpload.size,
        invoice_date: date,
        concept: concept.trim() || null,
        amount: parsedAmount,
        file_hash: fileHash,
      });
      if (error) throw new Error("No se ha podido guardar la factura en la base de datos.");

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

  const bigBtn =
    "flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-3 py-3 text-base font-semibold active:scale-[0.98] transition";

  return (
    <section className="space-y-4">
      {scanning && (
        <DocumentScanner
          file={scanning}
          onDone={(pdf) => {
            setFile(pdf);
            setScanning(null);
          }}
          onUseOriginal={() => {
            setFile(scanning);
            setScanning(null);
          }}
          onCancel={() => setScanning(null)}
        />
      )}
      <h1 className="text-2xl font-bold">Subir factura</h1>

      <form ref={formRef} onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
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
          accept="application/pdf,image/*"
          className="hidden"
          onChange={onFileChosen}
        />

        {file ? (
          <div className="flex items-center gap-3 rounded-xl bg-brand-50 p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{file.name}</p>
              <p className="text-sm text-gray-600">{formatBytes(file.size)}</p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => setFile(null)}
              className="min-h-11 rounded-xl px-3 text-sm font-medium text-gray-700 active:bg-white disabled:opacity-50"
            >
              Cambiar
            </button>
          </div>
        ) : (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className={`${bigBtn} border-brand-500 bg-brand-50 text-brand-700`}
            >
              <span className="text-2xl" aria-hidden>📷</span>
              Escanear factura
            </button>
            <button
              type="button"
              onClick={() => pickerRef.current?.click()}
              className={`${bigBtn} border-gray-300 bg-white text-gray-700`}
            >
              <span className="text-2xl" aria-hidden>📄</span>
              PDF o imagen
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
              onChange={(e) => setDate(e.target.value)}
              className="block h-12 w-full rounded-xl border border-gray-300 bg-white px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="importe" className="block text-sm font-medium text-gray-700">
              Importe (€) <span className="font-normal text-gray-400">opc.</span>
            </label>
            <input
              id="importe"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="block h-12 w-full rounded-xl border border-gray-300 px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="concepto" className="block text-sm font-medium text-gray-700">
            Concepto <span className="font-normal text-gray-400">opcional</span>
          </label>
          <input
            id="concepto"
            type="text"
            maxLength={200}
            placeholder="Ej.: Gasolina, material, comida…"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            className="block h-12 w-full rounded-xl border border-gray-300 px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
        </div>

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
          <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm font-medium text-brand-700">
            ✓ {status.message}
          </p>
        )}
        {status.kind === "error" && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {status.message}
          </p>
        )}

        <button
          type="submit"
          disabled={!file || busy}
          className="min-h-14 w-full rounded-2xl bg-brand-600 px-4 text-lg font-semibold text-white shadow-sm active:bg-brand-700 disabled:bg-gray-300"
        >
          {busy ? "Subiendo…" : "Subir factura"}
        </button>
        <p className="text-center text-xs text-gray-400">PDF o imagen, máximo 20 MB.</p>
      </form>
    </section>
  );
}
