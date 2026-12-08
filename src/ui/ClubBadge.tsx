import React, { useState } from 'react';
import { Club } from '../types/game';

interface ClubBadgeProps {
  club: Club;
  size?: number;
  className?: string;
}

export const ClubBadge: React.FC<ClubBadgeProps> = ({ club, size = 40, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        style={{
          width: size,
          height: size,
          backgroundColor: club.primaryColor,
          borderColor: club.trimColor,
        }}
        className={`inline-flex items-center justify-center rounded-lg border-2 font-display font-extrabold text-xs tracking-wider text-white shadow-sm shrink-0 ${className}`}
        aria-label={club.name}
      >
        {club.shortName}
      </div>
    );
  }

  return (
    <img
      src={club.crestPath}
      alt={`Escudo ${club.name}`}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`object-contain shrink-0 select-none ${className}`}
    />
  );
};
