import type { ApartmentDocument, PointPx } from '../domain/apartment-document';

export interface DerivedApartmentGeometry {
  footprintAreaPx2: number;
  centroidPx: { x: number; y: number };
  metresPerPixel: number;
}

export function deriveApartmentGeometry(document: ApartmentDocument): DerivedApartmentGeometry {
  const footprintAreaPx2 = polygonArea(document.shell.footprintPx);
  return {
    footprintAreaPx2,
    centroidPx: polygonCentroid(document.shell.footprintPx),
    metresPerPixel: Math.sqrt(document.metadata.targetAreaM2 / footprintAreaPx2)
  };
}

export function pxPointToWorld(point: PointPx, geometry: DerivedApartmentGeometry): { x: number; z: number } {
  const worldX = (point[0] - geometry.centroidPx.x) * geometry.metresPerPixel;
  return {
    x: -worldX,
    z: (geometry.centroidPx.y - point[1]) * geometry.metresPerPixel
  };
}

export function polygonArea(points: PointPx[]): number {
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[(index + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) * 0.5;
}

export function polygonCentroid(points: PointPx[]): { x: number; y: number } {
  let signedArea = 0;
  let centroidX = 0;
  let centroidY = 0;

  for (let index = 0; index < points.length; index += 1) {
    const [x0, y0] = points[index];
    const [x1, y1] = points[(index + 1) % points.length];
    const cross = x0 * y1 - x1 * y0;
    signedArea += cross;
    centroidX += (x0 + x1) * cross;
    centroidY += (y0 + y1) * cross;
  }

  signedArea *= 0.5;
  return {
    x: centroidX / (6 * signedArea),
    y: centroidY / (6 * signedArea)
  };
}
