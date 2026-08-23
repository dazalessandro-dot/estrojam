"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function RoomQrCode({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    QRCode.toDataURL(value, {
      margin: 1,
      width: 280,
      color: {
        dark: "#070a10",
        light: "#f7f2ea",
      },
    }).then((dataUrl) => {
      if (!cancelled) {
        setSrc(dataUrl);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [value]);

  if (!src) {
    return <div className="aspect-square w-full animate-pulse bg-[var(--line)]" aria-label="Generating QR code" />;
  }

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="QR code for joining this Jam" className="aspect-square w-full" />;
}
