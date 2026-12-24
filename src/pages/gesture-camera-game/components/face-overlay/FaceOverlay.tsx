import type { FaceOverlayRegion } from '../../types';
import './FaceOverlay.css';

interface FaceOverlayProps {
  regions: FaceOverlayRegion[];
}

export function FaceOverlay({ regions }: FaceOverlayProps) {
  if (regions.length === 0) {
    return null;
  }

  return (
    <div className="face-overlay" aria-hidden="true">
      {regions.map((region, index) => (
        <span
          className={`face-overlay__region face-overlay__region--${region.kind}`}
          key={`${region.kind}-${index}`}
          style={{
            height: `${region.height * 100}%`,
            left: `${region.x * 100}%`,
            top: `${region.y * 100}%`,
            width: `${region.width * 100}%`,
          }}
        />
      ))}
    </div>
  );
}
