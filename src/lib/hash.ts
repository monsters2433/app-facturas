/** Mejora 10: huella SHA-256 (hex) del archivo para detectar duplicados. null si el navegador no puede. */
export async function sha256Hex(data: Blob | ArrayBuffer): Promise<string | null> {
  try {
    if (typeof crypto === "undefined" || !crypto.subtle) return null;
    const buf = data instanceof ArrayBuffer ? data : await data.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}
