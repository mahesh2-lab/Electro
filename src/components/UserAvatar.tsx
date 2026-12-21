"use client";

import Image from "next/image";
import { useState } from "react";
import { safeAvatarImage } from "../lib/avatar";

export function UserAvatar({ image, initials, size = 32 }: { image?: string | null; initials: string; size?: number }) {
  const src = safeAvatarImage(image);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || src === failedSrc) return <span aria-hidden="true">{initials}</span>;
  return <Image className="cb-user-avatar-image" src={src} alt="" width={size} height={size} unoptimized referrerPolicy="no-referrer" onError={() => setFailedSrc(src)} />;
}
