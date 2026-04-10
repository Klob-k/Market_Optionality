const EARTH_RADIUS_MI = 3958.8;
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export function haversineMiles(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * DEG;
  const dLon = (lon2 - lon1) * DEG;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.sqrt(a));
}

export function destinationPoint(lat, lon, bearingDeg, distanceMiles) {
  const angular = distanceMiles / EARTH_RADIUS_MI;
  const bearing = bearingDeg * DEG;
  const lat1 = lat * DEG;
  const lon1 = lon * DEG;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) +
      Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );

  return [lat2 * RAD, lon2 * RAD];
}

export function buildRadiusPolygon(lat, lon, miles, points = 64) {
  const result = new Array(points);
  for (let i = 0; i < points; i++) {
    const bearing = (360 * i) / points;
    result[i] = destinationPoint(lat, lon, bearing, miles);
  }
  return result;
}

const DEFAULT_BOUNDS = {
  latMin: 24,
  latMax: 50,
  lonMin: -125,
  lonMax: -66,
};

export function projectEquirectangular(
  { lat, lon },
  { width, height, bounds = DEFAULT_BOUNDS, padding = 20 } = {},
) {
  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const x =
    padding +
    ((lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)) * innerW;
  const y =
    padding +
    ((bounds.latMax - lat) / (bounds.latMax - bounds.latMin)) * innerH;
  return { x, y };
}
