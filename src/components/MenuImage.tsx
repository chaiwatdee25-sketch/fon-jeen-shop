import { useState } from 'react';
import { Utensils } from 'lucide-react';
import { resolveAssetUrl } from '../utils/assetUrl';

interface MenuImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function MenuImage({ src, alt, className = '' }: MenuImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveAssetUrl(src);

  if (failed || !resolvedSrc) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-stone-100 via-amber-50/60 to-stone-200 flex flex-col items-center justify-center p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Utensils className="w-8 h-8 text-amber-700/70 mb-2" />
        <span className="text-sm font-medium text-zinc-700 max-w-[20ch] leading-snug">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
