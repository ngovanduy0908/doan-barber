"use client";

import { useActionState, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Phone } from "lucide-react";
import { login, type LoginState } from "./actions";

type Mode = "email" | "phone";

const MODES: { id: Mode; label: string; icon: typeof Mail }[] = [
  { id: "phone", label: "Số điện thoại", icon: Phone },
  { id: "email", label: "Email", icon: Mail },
];

const ease = [0.22, 1, 0.36, 1] as const;
const item = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease } },
};

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, undefined);
  const [mode, setMode] = useState<Mode>("phone");
  const [showPw, setShowPw] = useState(false);

  const Icon = mode === "email" ? Mail : Phone;

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.4 } } }}
      className="w-full max-w-sm"
    >
      <motion.div variants={item} className="mb-8">
        <h2 className="text-3xl font-semibold text-cream">Chào mừng trở lại</h2>
        <p className="mt-2 text-cream/55">Đăng nhập để vào hệ thống quản lý</p>
      </motion.div>

      {/* Chọn kiểu đăng nhập: thanh trượt */}
      <motion.div
        variants={item}
        role="tablist"
        className="relative mb-6 grid grid-cols-2 rounded-xl border border-white/10 bg-white/5 p-1"
      >
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => setMode(m.id)}
            className="relative z-10 flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors aria-selected:text-ink text-cream/70 hover:text-cream aria-selected:hover:text-ink"
          >
            {mode === m.id && (
              <motion.span
                layoutId="mode-pill"
                className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-r from-gold to-gold-light shadow-lg shadow-gold/20"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <m.icon className="size-4" />
            {m.label}
          </button>
        ))}
      </motion.div>

      <form action={action} className="space-y-4">
        <motion.div variants={item}>
          <label htmlFor="identifier" className="mb-1.5 block text-sm text-cream/70">
            {mode === "email" ? "Email" : "Số điện thoại"}
          </label>
          <div className="group relative">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={mode}
                initial={{ opacity: 0, scale: 0.5, rotate: -30 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.5, rotate: 30 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-cream/40 group-focus-within:text-gold"
              >
                <Icon className="size-4.5" />
              </motion.span>
            </AnimatePresence>
            <input
              key={mode}
              id="identifier"
              name="identifier"
              type={mode === "email" ? "email" : "tel"}
              inputMode={mode === "email" ? "email" : "tel"}
              autoComplete={mode === "email" ? "email" : "tel"}
              placeholder={mode === "email" ? "ten@email.com" : "0901 234 567"}
              defaultValue={state?.identifier}
              required
              className="h-12 w-full rounded-xl border border-white/10 bg-white/5 pr-4 pl-11 text-cream outline-none transition placeholder:text-cream/25 focus:border-gold/70 focus:bg-white/[0.07] focus:ring-4 focus:ring-gold/15"
            />
          </div>
        </motion.div>

        <motion.div variants={item}>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="text-sm text-cream/70">
              Mật khẩu
            </label>
            <span className="text-xs text-cream/40">Quên mật khẩu? Liên hệ quản lý</span>
          </div>
          <div className="group relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-cream/40 group-focus-within:text-gold" />
            <input
              id="password"
              name="password"
              type={showPw ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              required
              className="h-12 w-full rounded-xl border border-white/10 bg-white/5 pr-12 pl-11 text-cream outline-none transition placeholder:text-cream/25 focus:border-gold/70 focus:bg-white/[0.07] focus:ring-4 focus:ring-gold/15"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-cream/40 transition hover:bg-white/5 hover:text-cream"
            >
              {showPw ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
            </button>
          </div>
        </motion.div>

        {/* Báo lỗi: rung nhẹ */}
        <AnimatePresence>
          {state?.error && (
            <motion.p
              key={state.at}
              role="alert"
              initial={{ opacity: 0, x: 0 }}
              animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300"
            >
              {state.error}
            </motion.p>
          )}
        </AnimatePresence>

        <motion.div variants={item} className="pt-2">
          <motion.button
            type="submit"
            disabled={pending}
            whileHover={{ scale: pending ? 1 : 1.015 }}
            whileTap={{ scale: 0.98 }}
            className="group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-gold to-gold-light font-semibold text-ink shadow-lg shadow-gold/25 transition disabled:opacity-80"
          >
            {/* Vệt sáng lướt qua khi rê chuột */}
            <span className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/40 opacity-0 blur-md transition-all duration-700 group-hover:left-[120%] group-hover:opacity-100" />
            {pending ? (
              <>
                <Loader2 className="size-5 animate-spin" /> Đang đăng nhập…
              </>
            ) : (
              <>
                Đăng nhập
                <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </motion.button>
        </motion.div>
      </form>
    </motion.div>
  );
}
