import React, { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

interface ComparisonSliderProps {
  originalUrl: string;
  coloredUrl: string;
  alt: string;
  className?: string;
}

export const ComparisonSlider: React.FC<ComparisonSliderProps> = ({
  originalUrl,
  coloredUrl,
  alt,
  className = '',
}) => {
  const [position, setPosition] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updatePosition = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(2, Math.min(98, pct)));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updatePosition(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) updatePosition(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      className={`relative select-none overflow-hidden rounded-xl bg-zinc-950 touch-none cursor-ew-resize ${className}`}
    >
      {/* Full colored image underneath */}
      <img
        src={coloredUrl}
        alt={`${alt} — ranglangan`}
        referrerPolicy="no-referrer"
        draggable={false}
        className="block w-full h-auto"
      />

      {/* Clipped original B&W image on left */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img
          src={originalUrl}
          alt={`${alt} — asl qora-oq`}
          referrerPolicy="no-referrer"
          draggable={false}
          className="block w-full h-full object-cover"
        />
      </div>

      {/* Divider line & handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.8)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-[#09090B]/90 text-white shadow-lg">
          <MoveHorizontal className="h-4 w-4" />
        </div>
      </div>

      {/* Subtle corner labels */}
      <div className="pointer-events-none absolute left-3 top-3 rounded bg-black/70 px-2 py-1 text-xs font-medium text-zinc-200">
        Asl qora-oq
      </div>
      <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/70 px-2 py-1 text-xs font-medium text-zinc-100">
        Rangli natija
      </div>
    </div>
  );
};
