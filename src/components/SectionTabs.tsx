import { SlidingTabs } from "./SlidingTabs";

/** Pestañas principales: las usan la cabecera y su esqueleto de carga. */
export function SectionTabs({ current }: { current?: "subir" | "facturas" }) {
  return (
    <SlidingTabs
      id="secciones"
      label="Secciones"
      variant="underline"
      className="mx-auto flex max-w-2xl gap-6 px-4"
      active={current}
      items={[
        { key: "subir", label: "Subir", href: "/subir" },
        { key: "facturas", label: "Por meses", href: "/facturas" },
      ]}
    />
  );
}
