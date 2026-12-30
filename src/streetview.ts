// Same map projection as tools/build_data.py: metres east and south of this point.
const LON0 = -88, LAT0 = 42.09, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 111132;

/**
 * A free Google Maps link that opens Street View at a spot, looking along (dx, dz). It needs no key or account.
 * Google's terms don't allow saving the pictures or building from them, so the site only ever links to them.
 */
export function streetView(x: number, z: number, dx: number, dz: number): string {
  const heading = Math.round((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${(LAT0 - z / KZ).toFixed(6)}%2C${(LON0 + x / KX).toFixed(6)}&heading=${heading}`;
}
