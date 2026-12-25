export type LatLng = { lat: number; lng: number };

// Khung bao quanh Việt Nam (kể cả đảo gần bờ) để chặn chấm nhầm
export const inVietnam = ({ lat, lng }: LatLng) => lat >= 8 && lat <= 23.5 && lng >= 102 && lng <= 110;

// Bản đồ Google nhúng theo tọa độ, không cần khóa API (chỉ để xem)
export const googleEmbedUrl = ({ lat, lng }: LatLng) => `https://www.google.com/maps?q=${lat},${lng}&z=16&hl=vi&output=embed`;
export const googleMapsUrl = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

/** Khoảng cách đường chim bay, mét */
export function metersBetween(a: LatLng, b: LatLng) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
}
