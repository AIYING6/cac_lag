import { memo } from 'react';
import { Circle } from 'react-leaflet';
import type { ThreatZone } from '@/types/battlefield';
import { THREAT_WIRE_RING_COUNT_2D, getThreatSpherePalette } from '../effects/threatZoneVisuals';

interface ThreatZoneHeatmap2DProps {
  zones: ThreatZone[];
}

function ThreatZoneHeatmap2D({ zones }: ThreatZoneHeatmap2DProps) {
  return (
    <>
      {zones.flatMap((zone) => {
        const lat = zone.center?.lat;
        const lon = zone.center?.lon;
        const radius = zone.radius;
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(radius) || radius <= 0) {
          return [];
        }

        const coalition = zone.coalition === 'blue' ? 'blue' : 'red';
        const palette = getThreatSpherePalette(coalition);
        const center: [number, number] = [lat, lon];
        const layers = [];

        layers.push(
          <Circle
            key={`${zone.id}-fill`}
            center={center}
            radius={radius}
            pathOptions={{
              color: palette.stroke,
              weight: 0,
              fillColor: palette.fill,
              fillOpacity: palette.fillOpacity,
            }}
          />,
        );

        for (let i = 1; i <= THREAT_WIRE_RING_COUNT_2D; i += 1) {
          const ratio = i / THREAT_WIRE_RING_COUNT_2D;
          const ringRadius = radius * ratio;
          const isOuter = i === THREAT_WIRE_RING_COUNT_2D;
          layers.push(
            <Circle
              key={`${zone.id}-wire-${i}`}
              center={center}
              radius={ringRadius}
              pathOptions={{
                color: palette.stroke,
                weight: isOuter ? 1.6 : 1,
                opacity: 0.22 + ratio * 0.5,
                fillOpacity: 0,
                dashArray: i % 2 === 0 ? '5 7' : undefined,
              }}
            />,
          );
        }

        return layers;
      })}
    </>
  );
}

export default memo(ThreatZoneHeatmap2D);
