"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatMonthLabel, shiftMonth } from "@/lib/format";

export function MonthPicker({
  month,
  basePath,
  extraQuery = "",
}: {
  month: string;
  basePath: string;
  extraQuery?: string;
}) {
  const router = useRouter();
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);

  const btn =
    "flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 active:bg-gray-100";

  return (
    <div className="flex items-center gap-2">
      <Link href={`${basePath}?mes=${prev}${extraQuery}`} className={btn} aria-label="Mes anterior" scroll={false}>
        <ChevronLeft size={20} aria-hidden />
      </Link>
      <label className="relative flex h-12 min-w-0 flex-1 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 font-medium">
        <span className="truncate">{formatMonthLabel(month)}</span>
        <input
          type="month"
          aria-label="Elegir mes"
          value={month}
          onChange={(e) => {
            const v = e.target.value;
            if (/^\d{4}-\d{2}$/.test(v)) router.push(`${basePath}?mes=${v}${extraQuery}`, { scroll: false });
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <Link href={`${basePath}?mes=${next}${extraQuery}`} className={btn} aria-label="Mes siguiente" scroll={false}>
        <ChevronRight size={20} aria-hidden />
      </Link>
    </div>
  );
}
