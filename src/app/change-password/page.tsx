import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: `Đổi mật khẩu – ${BRAND_NAME}` };

export default function ChangePasswordPage() {
  return (
    <main className="grain relative isolate flex min-h-dvh flex-1 items-center justify-center overflow-hidden bg-ink px-6 py-10 text-cream">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 -left-40 size-[32rem] animate-[float_18s_ease-in-out_infinite] rounded-full bg-gold/15 blur-3xl" />
        <div className="absolute -right-32 -bottom-48 size-[28rem] animate-[float_22s_ease-in-out_infinite_reverse] rounded-full bg-[#1d3f8a]/15 blur-3xl" />
      </div>
      <div className="w-full max-w-sm">
        <div className="barber-stripes mb-5 h-2 w-20 rounded-full" />
        <p className="text-shine mb-8 text-3xl font-bold">{BRAND_NAME}</p>
        <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
          <Suspense fallback={<p className="text-cream/60">Đang tải…</p>}>
            <FormLoader />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function FormLoader() {
  const user = await getCurrentUser({ allowMustChange: true });
  return <ChangePasswordForm fullName={user.fullName} firstTime={user.mustChangePassword} />;
}
