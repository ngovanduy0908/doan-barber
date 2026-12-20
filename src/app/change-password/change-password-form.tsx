"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { logout } from "@/app/login/actions";
import { changePassword, type ChangePwState } from "./actions";

const inputCls =
  "h-12 w-full rounded-xl border border-white/10 bg-white/5 pr-12 pl-4 text-cream outline-none transition placeholder:text-cream/25 focus:border-gold/70 focus:ring-4 focus:ring-gold/15 aria-invalid:border-red-400/70";

export function ChangePasswordForm({ fullName, firstTime }: { fullName: string; firstTime: boolean }) {
  const [state, action, pending] = useActionState<ChangePwState, FormData>(changePassword, undefined);
  const [show, setShow] = useState(false);
  const [next, setNext] = useState("");
  const strength = scorePassword(next);

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
      <div className="mb-6 flex items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-gold/40 bg-gold/10 text-gold">
          {firstTime ? <ShieldCheck className="size-5" /> : <KeyRound className="size-5" />}
        </div>
        <div>
          <h1 className="text-xl font-semibold">{firstTime ? "Đặt mật khẩu của bạn" : "Đổi mật khẩu"}</h1>
          <p className="mt-1 text-sm text-cream/60">
            {firstTime
              ? `Chào ${fullName}! Bạn đang dùng mật khẩu tạm. Hãy đặt mật khẩu riêng để tiếp tục.`
              : "Nhập mật khẩu hiện tại và mật khẩu mới."}
          </p>
        </div>
      </div>

      <form action={action} className="space-y-4">
        {!firstTime && (
          <PwField label="Mật khẩu hiện tại" name="current" show={show} invalid={state?.field === "current"} autoComplete="current-password" />
        )}
        <div>
          <PwField
            label="Mật khẩu mới"
            name="next"
            show={show}
            invalid={state?.field === "next"}
            autoComplete="new-password"
            value={next}
            onChange={setNext}
          />
          {/* Thanh độ mạnh mật khẩu */}
          <div className="mt-2 flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < strength.score ? strength.color : "bg-white/10"}`} />
            ))}
          </div>
          <p className="mt-1 text-xs text-cream/50">{next ? strength.label : "Ít nhất 6 ký tự. Nên trộn chữ và số."}</p>
        </div>
        <PwField label="Nhập lại mật khẩu mới" name="confirm" show={show} invalid={state?.field === "confirm"} autoComplete="new-password" />

        <label className="flex cursor-pointer items-center gap-2 text-sm text-cream/60">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="accent-[#d4a24c]" />
          {show ? <Eye className="size-4" /> : <EyeOff className="size-4" />} Hiện mật khẩu
        </label>

        <AnimatePresence>
          {state?.error && (
            <motion.p
              key={state.at}
              role="alert"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300"
            >
              {state.error}
            </motion.p>
          )}
        </AnimatePresence>

        <button
          type="submit"
          disabled={pending}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold to-gold-light font-semibold text-ink shadow-lg shadow-gold/25 transition hover:brightness-105 disabled:opacity-80"
        >
          {pending ? <Loader2 className="size-5 animate-spin" /> : null}
          {pending ? "Đang lưu…" : firstTime ? "Lưu và vào hệ thống" : "Đổi mật khẩu"}
        </button>
      </form>

      <div className="mt-6 flex justify-center text-sm text-cream/50">
        {firstTime ? (
          <button type="button" onClick={() => logout()} className="inline-flex items-center gap-1.5 hover:text-cream">
            <LogOut className="size-4" /> Đăng xuất
          </button>
        ) : (
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-cream">
            <ArrowLeft className="size-4" /> Quay lại
          </Link>
        )}
      </div>
    </motion.div>
  );
}

function PwField({
  label,
  name,
  show,
  invalid,
  autoComplete,
  value,
  onChange,
}: {
  label: string;
  name: string;
  show: boolean;
  invalid?: boolean;
  autoComplete: string;
  value?: string;
  onChange?: (v: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-cream/70">{label}</span>
      <input
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        required
        aria-invalid={invalid || undefined}
        className={inputCls}
        {...(onChange ? { value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value) } : {})}
      />
    </label>
  );
}

function scorePassword(pw: string) {
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[a-zA-Z]/.test(pw) && /\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw) || /[A-Z]/.test(pw)) score++;
  const map = [
    { label: "Quá ngắn", color: "bg-red-500" },
    { label: "Yếu", color: "bg-red-500" },
    { label: "Tạm được", color: "bg-amber-500" },
    { label: "Khá mạnh", color: "bg-lime-500" },
    { label: "Mạnh", color: "bg-emerald-500" },
  ];
  return { score, ...map[score] };
}
