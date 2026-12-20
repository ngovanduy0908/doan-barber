import type { Metadata } from "next";
import { BRAND_NAME, BRAND_SLOGAN } from "@/lib/brand";
import { BrandPanel } from "./brand-panel";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: `Đăng nhập – ${BRAND_NAME}` };

export default function LoginPage() {
  return (
    <main className="grain relative isolate flex min-h-dvh flex-1 overflow-hidden bg-ink text-cream">
      {/* Đốm sáng nền chuyển động chậm */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 -left-40 size-[36rem] animate-[float_18s_ease-in-out_infinite] rounded-full bg-gold/15 blur-3xl" />
        <div className="absolute -right-32 -bottom-48 size-[32rem] animate-[float_22s_ease-in-out_infinite_reverse] rounded-full bg-[#b3242b]/15 blur-3xl" />
        <div className="absolute top-1/3 left-1/2 size-[24rem] animate-[float_26s_ease-in-out_infinite] rounded-full bg-[#1d3f8a]/15 blur-3xl" />
      </div>

      <div className="grid w-full lg:grid-cols-[1.1fr_1fr]">
        {/* Bên trái: thương hiệu (chỉ hiện trên màn hình lớn) */}
        <section className="hidden border-r border-white/5 lg:block">
          <BrandPanel />
        </section>

        {/* Bên phải: form đăng nhập */}
        <section className="flex flex-col items-center justify-center px-6 py-10 sm:px-10">
          {/* Thương hiệu thu gọn cho điện thoại */}
          <div className="mb-10 w-full max-w-sm lg:hidden">
            <div className="barber-stripes mb-5 h-2 w-20 rounded-full" />
            <p className="text-shine text-4xl font-bold">{BRAND_NAME}</p>
            <p className="mt-2 text-cream/70 italic">“{BRAND_SLOGAN}”</p>
          </div>

          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-white/[0.03] p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
            <LoginForm />
          </div>

          <p className="mt-8 text-xs text-cream/30">© 2026 {BRAND_NAME}. Hệ thống quản lý nội bộ.</p>
        </section>
      </div>
    </main>
  );
}
 