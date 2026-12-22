"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

type Box = { left: number; width: number };

// Última posición del marcador de cada menú: al cambiar de pantalla el menú se vuelve
// a montar, y así el marcador se desliza desde donde estaba.
const lastBox = new Map<string, Box>();

export type TabItem = { key: string; label: string; href?: string };

/** Menú de opciones con un marcador que se desliza hasta la opción elegida. */
export function SlidingTabs({
  id,
  label,
  items,
  active,
  variant,
  className = "",
  onSelect,
}: {
  id: string;
  label: string;
  items: TabItem[];
  active: string | undefined;
  variant: "segmented" | "underline" | "dark";
  className?: string;
  /** Sin href, las opciones son botones. */
  onSelect?: (key: string) => void;
}) {
  // La opción tocada se marca al instante, sin esperar a que responda el servidor.
  const [picked, setPicked] = useState(active);
  const [prevActive, setPrevActive] = useState(active);
  if (prevActive !== active) {
    setPrevActive(active);
    setPicked(active);
  }

  const refs = useRef(new Map<string, HTMLElement>());
  const navRef = useRef<HTMLElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);

  // El marcador se mueve directamente en el DOM: así la transición CSS lo desliza.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const span = markerRef.current;
    const place = (box: Box) => {
      if (!span) return;
      span.style.width = `${box.width}px`;
      span.style.transform = `translateX(${box.left}px)`;
    };
    const measure = () => {
      const el = picked ? refs.current.get(picked) : undefined;
      if (!nav || !span || !el) return;
      if (!nav.dataset.ready) {
        // Recién montado: parte sin animar de donde quedó la vez anterior.
        const from = lastBox.get(id);
        span.style.transition = "none";
        place(from ?? { left: el.offsetLeft, width: el.offsetWidth });
        void span.offsetWidth;
        span.style.transition = "";
        nav.dataset.ready = "1";
      }
      place({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    return () => {
      window.removeEventListener("resize", measure);
      // Se guarda dónde se ve ahora mismo, aunque el deslizamiento no haya terminado.
      if (nav?.dataset.ready && span) {
        const rect = span.getBoundingClientRect();
        lastBox.set(id, { left: rect.left - nav.getBoundingClientRect().left, width: rect.width });
      }
    };
  }, [id, picked]);

  const marker = {
    segmented: "top-1 bottom-1 rounded-md bg-white ring-1 ring-gray-300",
    underline: "bottom-0 h-0.5 bg-accent",
    dark: "inset-y-1 rounded-full bg-white",
  }[variant];

  // Antes de medir (primera carga) la opción elegida lleva su propio marcado.
  const itemClass = (on: boolean) =>
    ({
      segmented: `justify-center rounded-md px-1 text-center text-sm ${on ? "text-ink" : "text-gray-600"} ${on ? "bg-white ring-1 ring-gray-300 group-data-ready:bg-transparent group-data-ready:ring-0" : ""}`,
      underline: `border-b-2 ${on ? "border-accent text-brand-700 group-data-ready:border-transparent" : "border-transparent text-gray-600"}`,
      dark: `justify-center rounded-full px-4 text-sm ${on ? "text-gray-900" : "text-white"} ${on ? "bg-white group-data-ready:bg-transparent" : ""}`,
    })[variant];

  return (
    <nav ref={navRef} aria-label={label} className={`group relative ${className}`}>
      <span
        ref={markerRef}
        aria-hidden
        data-marker={id}
        className={`absolute left-0 opacity-0 group-data-ready:opacity-100 transition-[transform,width] duration-300 ease-out motion-reduce:transition-none ${marker}`}
      />
      {items.map((item) => {
        const on = item.key === picked;
        const cls = `relative flex min-h-11 items-center font-semibold transition-colors duration-300 ${itemClass(on)}`;
        const ref = (el: HTMLElement | null) => {
          if (el) refs.current.set(item.key, el);
          else refs.current.delete(item.key);
        };
        return item.href ? (
          <Link
            key={item.key}
            ref={ref}
            href={item.href}
            scroll={id === "secciones"}
            aria-current={on ? "page" : undefined}
            onClick={() => setPicked(item.key)}
            className={cls}
          >
            {item.label}
          </Link>
        ) : (
          <button
            key={item.key}
            ref={ref}
            type="button"
            aria-pressed={on}
            onClick={() => {
              setPicked(item.key);
              onSelect?.(item.key);
            }}
            className={cls}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
