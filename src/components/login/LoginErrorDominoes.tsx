import { motion } from "framer-motion";

/**
 * Microinteração de erro: caixinhas caem como dominó quando a senha erra,
 * em vez de só tremer o formulário.
 */
export function LoginErrorDominoes() {
  const boxes = [0, 1, 2, 3, 4, 5];
  return (
    <div className="pointer-events-none fixed inset-x-0 top-24 z-50 flex justify-center" role="status" aria-label="Senha incorreta">
      <div className="flex items-end gap-2">
        {boxes.map((i) => (
          <motion.span
            key={i}
            className="block h-11 w-8 rounded-lg border border-red-400/70 bg-red-400/10"
            style={{ transformOrigin: "bottom right" }}
            initial={{ rotate: 0, y: 0, opacity: 1 }}
            animate={{ rotate: [0, 0, 72, 72, 0], y: [0, 0, 6, 6, 0], opacity: [1, 1, 1, 0.9, 0] }}
            transition={{ duration: 1.1, delay: i * 0.09, times: [0, 0.15, 0.45, 0.85, 1], ease: "easeIn" }}
          />
        ))}
      </div>
    </div>
  );
}
