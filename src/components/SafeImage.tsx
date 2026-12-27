import { useState } from 'react';
import { Building2, UserRound } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackType?: 'hospital' | 'doctor';
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackType = 'hospital',
  fallbackLabel,
}: SafeImageProps) {
  const [failed, setFailed] = useState(!src);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#E6F1FA] to-[#E6F7F5] text-[#1769AA] ${className}`}
      >
        {fallbackType === 'doctor' ? (
          <UserRound className="w-8 h-8 opacity-75" aria-hidden="true" />
        ) : (
          <Building2 className="w-8 h-8 opacity-75" aria-hidden="true" />
        )}
        {fallbackLabel && (
          <span className="mt-2 text-xs font-medium text-[#172B4D] px-3 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
