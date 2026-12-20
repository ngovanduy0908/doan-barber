"use client";

import { motion } from "motion/react";
import { Scissors } from "lucide-react";
import { BRAND_NAME, BRAND_SLOGAN, BRAND_TAGLINE } from "@/lib/brand";

const ease = [0.22, 1, 0.36, 1] as const;

export function BrandPanel() {
  const letters = Array.from(BRAND_NAME);

  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden p-10 xl:p-14">
      {/* Cột sọc barber bên trái */}
      <motion.div
        className="barber-stripes absolute top-0 bottom-0 left-10 w-3 rounded-full opacity-80 xl:left-14"
        initial={{ scaleY: 0 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 1.2, ease }}
        style={{ transformOrigin: "top" }}
      />

      <motion.div
        className="flex items-center gap-3 pl-8 text-sm tracking-[0.3em] text-cream/60 uppercase"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.8, ease }}
      >
        <span>Est. 2026</span>
        <span className="h-px w-10 bg-gold/60" />
        <span>Barbershop</span>
      </motion.div>

      <div className="pl-8">
        {/* Kéo cắt bay vào rồi lơ lửng */}
        <motion.div
          initial={{ opacity: 0, rotate: -120, x: -40 }}
          animate={{ opacity: 1, rotate: 0, x: 0 }}
          transition={{ delay: 0.2, duration: 1.1, ease }}
          className="mb-8 inline-flex"
        >
          <motion.div
            animate={{ y: [0, -8, 0], rotate: [0, -6, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="grid size-16 place-items-center rounded-2xl border border-gold/40 bg-gold/10 text-gold shadow-[0_0_40px_-8px] shadow-gold/50"
          >
            <Scissors className="size-8" strokeWidth={1.6} />
          </motion.div>
        </motion.div>

        {/* Tên thương hiệu hiện từng chữ */}
        <h1 className="font-heading text-6xl leading-none font-bold tracking-tight xl:text-7xl">
          {letters.map((ch, i) => (
            <motion.span
              key={i}
              className="text-shine inline-block"
              initial={{ opacity: 0, y: 40, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ delay: 0.5 + i * 0.06, duration: 0.7, ease }}
            >
              {ch === " " ? "\u00A0" : ch}
            </motion.span>
          ))}
        </h1>

        <motion.p
          className="mt-6 max-w-md text-2xl leading-snug font-light text-cream/90 italic xl:text-3xl"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.3, duration: 0.9, ease }}
        >
          “{BRAND_SLOGAN}”
        </motion.p>

        <motion.div
          className="mt-6 h-px bg-gradient-to-r from-gold to-transparent"
          initial={{ width: 0 }}
          animate={{ width: "60%" }}
          transition={{ delay: 1.6, duration: 1.2, ease }}
        />
      </div>

      <motion.p
        className="pl-8 text-sm tracking-[0.4em] text-gold/80 uppercase"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2, duration: 1 }}
      >
        {BRAND_TAGLINE}
      </motion.p>
    </div>
  );
}
