"use client";

// Chấm vị trí cửa hàng trên bản đồ OpenStreetMap (miễn phí, không cần tài khoản)
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inVietnam, type LatLng } from "@/lib/geo";
import { cn } from "@/lib/utils";

const PIN_HTML =
  '<svg viewBox="0 0 24 24" width="36" height="36" fill="#d97706" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 2px 2px rgb(0 0 0/.4))"><path d="M12 22s8-7.2 8-13a8 8 0 1 0-16 0c0 5.8 8 13 8 13z"/><circle cx="12" cy="9" r="3" fill="#fff" stroke="none"/></svg>';

type Hint = { tone: "info" | "error"; text: string } | null;

export function LocationPicker({
  value,
  onChange,
  street,
  ward,
  province,
}: {
  value: LatLng | null;
  onChange: (v: LatLng | null) => void;
  street: string; // số nhà, tên đường
  ward: string; // "Phường Long Biên"
  province: string; // "Hà Nội"
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<{ L: typeof Leaflet; map: Leaflet.Map } | null>(null);
  const markerRef = useRef<Leaflet.Marker | null>(null);
  const lastValid = useRef(value); // vị trí hợp lệ gần nhất
  const onChangeRef = useRef(onChange);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<"locate" | "search" | null>(null);
  const [hint, setHint] = useState<Hint>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Tạo bản đồ (leaflet cần trình duyệt nên tải sau khi hiện form)
  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    import("leaflet").then((m) => {
      const box = boxRef.current;
      if (disposed || !box) return;
      const L = m.default;
      const start = lastValid.current;
      const map = L.map(box).setView(start ? [start.lat, start.lng] : [16.2, 106.5], start ? 17 : 5);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
      }).addTo(map);
      map.on("click", (e) => pick(e.latlng));
      const observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(box);
      mapRef.current = { L, map };
      cleanup = () => {
        observer.disconnect();
        map.remove();
        mapRef.current = null;
        markerRef.current = null;
      };
      setReady(true);
    });
    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  function pick(p: LatLng) {
    if (!inVietnam(p)) return setHint({ tone: "error", text: "Vị trí này nằm ngoài Việt Nam." });
    setHint(null);
    onChangeRef.current({ lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) });
  }

  // Ghim đi theo giá trị đang chọn
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const marker = m.L.marker([value.lat, value.lng], {
        draggable: true,
        autoPan: true,
        alt: "Vị trí cửa hàng",
        icon: m.L.divIcon({ html: PIN_HTML, className: "", iconSize: [36, 36], iconAnchor: [18, 33] }),
      }).addTo(m.map);
      marker.on("dragend", () => {
        const p = marker.getLatLng();
        if (inVietnam(p)) pick(p);
        else if (lastValid.current) marker.setLatLng([lastValid.current.lat, lastValid.current.lng]);
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([value.lat, value.lng]);
    }
    lastValid.current = value;
  }, [ready, value]);

  function locateMe() {
    if (!window.isSecureContext || !navigator.geolocation) {
      return setHint({ tone: "error", text: "Trình duyệt chỉ cho lấy vị trí khi web chạy https. Bạn chạm vào bản đồ để chấm ghim nhé." });
    }
    setBusy("locate");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(null);
        const p = { lat: coords.latitude, lng: coords.longitude };
        pick(p);
        if (!inVietnam(p)) return;
        mapRef.current?.map.setView([p.lat, p.lng], coords.accuracy > 500 ? 15 : 18);
        const meters = Math.round(coords.accuracy);
        setHint(
          meters > 50
            ? { tone: "error", text: `Vị trí có thể lệch tới ${meters.toLocaleString("vi-VN")} m. Kéo ghim về đúng cửa hàng nhé.` }
            : { tone: "info", text: `Đã lấy vị trí (sai số khoảng ${meters} m). Kéo ghim nếu chưa đúng.` },
        );
      },
      (err) => {
        setBusy(null);
        setHint({
          tone: "error",
          text:
            err.code === err.PERMISSION_DENIED
              ? "Bạn chưa cho phép trình duyệt lấy vị trí. Bật quyền vị trí hoặc chạm vào bản đồ để chấm ghim."
              : "Không lấy được vị trí. Bạn chạm vào bản đồ để chấm ghim nhé.",
        });
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  // Tìm địa chỉ đã nhập rồi tự chấm ghim. Bản đồ hiếm khi có số nhà nên ghim nằm trên đúng con đường, chủ kéo lại cho khớp
  async function goToAddress() {
    setBusy("search");
    setHint(null);
    try {
      const hit = street ? await findStreet(street, ward, province) : null;
      const map = mapRef.current?.map;
      if (hit) {
        const p = { lat: Number(hit.lat), lng: Number(hit.lon) };
        pick(p);
        map?.setView([p.lat, p.lng], 17);
        const otherWard = Object.values(hit.address ?? {}).find((v) => /^(Phường|Xã|Đặc khu) /.test(v));
        const mismatch = ward && otherWard && !Object.values(hit.address ?? {}).includes(ward);
        return setHint(
          mismatch
            ? { tone: "error", text: `Đã ghim, nhưng bản đồ ghi đường này thuộc ${otherWard}, không phải ${ward}. Bạn kiểm tra lại ô Xã / phường nhé.` }
            : { tone: "info", text: "Đã ghim gần địa chỉ này. Kéo ghim nếu chưa đúng cửa hàng." },
        );
      }
      const [area] = await geocode([ward, province]);
      if (!area) return setHint({ tone: "error", text: "Không tìm thấy khu vực này. Bạn kéo bản đồ tới cửa hàng rồi chạm để ghim nhé." });
      const [south, north, west, east] = area.boundingbox.map(Number);
      map?.fitBounds([[south, west], [north, east]]);
      setHint(
        street
          ? { tone: "error", text: `Bản đồ không có đường này nên chưa ghim được. Phóng to rồi chạm vào đúng cửa hàng để ${value ? "dời ghim cũ" : "chấm ghim"}.` }
          : { tone: "info", text: "Nhập thêm tên đường để tự ghim, hoặc phóng to rồi chạm vào đúng cửa hàng." },
      );
    } catch {
      setHint({ tone: "error", text: "Chưa tìm được lúc này. Bạn kéo bản đồ tới cửa hàng rồi chạm để ghim nhé." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-xl border">
        <div className="relative isolate">
          <div ref={boxRef} role="application" aria-label="Bản đồ chọn vị trí cửa hàng" className="h-64 w-full bg-muted" />
          {!ready && <Loader2 className="absolute inset-0 m-auto size-5 animate-spin text-muted-foreground" />}
        </div>
        <div className="space-y-2 border-t bg-muted/40 p-3">
          <div className="flex items-center gap-2 text-sm">
            <MapPin className={cn("size-4 shrink-0", value ? "text-primary" : "text-muted-foreground")} />
            {value ? (
              <>
                <span className="min-w-0 flex-1">
                  Đã ghim{" "}
                  <span className="text-xs text-muted-foreground tabular-nums">
                    ({value.lat}, {value.lng})
                  </span>
                </span>
                <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive">
                  <X className="size-3.5" /> Bỏ ghim
                </button>
              </>
            ) : (
              <span className="text-muted-foreground">Chưa ghim. Chạm vào bản đồ để chấm vị trí.</span>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" className="h-9" onClick={goToAddress} disabled={!ready || !!busy || !province}>
              {busy === "search" ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Tìm theo địa chỉ
            </Button>
            <Button type="button" variant="secondary" className="h-9" onClick={locateMe} disabled={!ready || !!busy}>
              {busy === "locate" ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />} Dùng vị trí của tôi
            </Button>
          </div>
        </div>
      </div>
      {hint && (
        <p role="status" className={cn("text-xs", hint.tone === "error" ? "text-destructive" : "text-muted-foreground")}>
          {hint.text}
        </p>
      )}
    </div>
  );
}

type Place = { lat: string; lon: string; category: string; boundingbox: string[]; address?: Record<string, string> };

// Thử lần lượt: đủ địa chỉ -> bỏ số nhà -> bỏ xã/phường (phòng khi chọn nhầm phường)
async function findStreet(street: string, ward: string, province: string): Promise<Place | null> {
  const noNumber = street.replace(/^(số\s+)?\d\S*\s+/i, "");
  const tries = [[street, ward, province], ...(noNumber !== street ? [[noNumber, ward, province]] : []), ...(ward ? [[street, province]] : [])];
  const wantsAlley = ALLEY.test(street);
  for (const [i, parts] of tries.entries()) {
    if (i > 0) await pause();
    // Bỏ kết quả tuyến tàu và chính xã/phường; ưu tiên đường lớn hơn ngõ nếu địa chỉ không ghi ngõ
    const places = (await geocode(parts)).filter((p) => p.category !== "railway" && p.category !== "boundary");
    const best = places.find((p) => wantsAlley || !ALLEY.test(p.address?.road ?? "")) ?? places[0];
    if (best) return best;
  }
  await pause();
  return null;
}

const ALLEY = /(^|\s)(ngõ|ngách|hẻm|kiệt)\s/i;
const pause = () => new Promise((r) => setTimeout(r, 1100)); // Nominatim giới hạn 1 lượt/giây

async function geocode(parts: string[]): Promise<Place[]> {
  const params = new URLSearchParams({
    q: parts.filter(Boolean).join(", "),
    format: "jsonv2",
    limit: "5",
    addressdetails: "1",
    countrycodes: "vn",
    "accept-language": "vi",
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}
