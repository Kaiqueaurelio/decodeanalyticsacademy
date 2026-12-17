import { motion } from "framer-motion";

/**
 * Microinteração de login: os pontinhos da senha incham, viram caixinhas
 * (estilo OTP) e rolam até formar um check de confirmação.
 */
export function LoginSuccessAnimation() {
  const dots = [0, 1, 2, 3, 4, 5];
  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role="status"
      aria-label="Login realizado"
    >
      <div className="relative flex h-16 items-center justify-center gap-2">
        {dots.map((i) => (
          <motion.span
            key={i}
            className="block border border-[#d7ff4f]/70 bg-[#d7ff4f]"
            initial={{ width: 10, height: 10, borderRadius: 999, opacity: 1 }}
            animate={{
              width: [10, 16, 34, 34, 0],
              height: [10, 16, 44, 44, 0],
              borderRadius: [999, 999, 10, 10, 999],
              opacity: [1, 1, 1, 1, 0],
              backgroundColor: ["#d7ff4f", "#d7ff4f", "rgba(215,255,79,0.08)", "rgba(215,255,79,0.08)", "rgba(215,255,79,0)"],
            }}
            transition={{ duration: 0.85, delay: i * 0.05, times: [0, 0.25, 0.55, 0.85, 1], ease: "easeInOut" }}
          />
        ))}
        <motion.svg
          viewBox="0 0 52 52"
          className="absolute h-16 w-16"
          initial={{ opacity: 0, scale: 0.6, rotate: -30 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ delay: 0.95, duration: 0.35, type: "spring", stiffness: 260, damping: 18 }}
          aria-hidden="true"
        >
          <circle cx="26" cy="26" r="24" fill="none" stroke="#d7ff4f" strokeWidth="2.5" />
          <motion.path
            d="M15 27l7 7 15-16"
            fill="none"
            stroke="#d7ff4f"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 1.05, duration: 0.3, ease: "easeOut" }}
          />
        </motion.svg>
      </div>
      <motion.p
        className="mt-4 text-sm font-medium text-white/85"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.1, duration: 0.25 }}
      >
        Login realizado
      </motion.p>
    </motion.div>
  );
}
