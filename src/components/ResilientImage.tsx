import { useState } from 'react';
import { Stethoscope } from 'lucide-react';
import { resolveAssetUrl } from '../lib/apiClient.ts';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveAssetUrl(src);

  if (failed || !resolvedSrc) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 to-sky-50 text-slate-500 p-6 text-center ${className}`}
      >
        <Stethoscope className="w-8 h-8 text-[#0EA5E9] mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-600">{fallbackLabel || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
