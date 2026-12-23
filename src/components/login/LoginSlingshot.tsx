import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import type { AsyncStatus } from "@/lib/motion";
import owlIcon from "@/assets/owl-icon-144.webp";

/**
 * Microinteração própria do login, inspirada na ideia de um estilingue:
 * ao enviar, a corujinha da Academy é puxada para trás pelo elástico;
 * no sucesso ela é lançada até o cartão com o selo de confirmação e,
 * no erro, bate numa barreira translúcida avermelhada e volta.
 *
 * Não simula verificação inexistente: é só o retorno visual do
 * envio real (RA/e-mail + senha). Com prefers-reduced-motion, mostra o
 * estado final direto, sem voo nem tremida.
 */

const AVATAR_BASE_X = 86;
const TARGET_X = 262;
const LAUNCH_OFFSET = TARGET_X - AVATAR_BASE_X; // 176
const BARRIER_HIT_OFFSET = 124; // centro em 210, encostando na barreira em 227

export function LoginSlingshot({
  status,
  pullLevel = 0,
}: {
  status: AsyncStatus;
  /** Campos preenchidos (0–2): puxa o elástico um pouquinho ao preencher. */
  pullLevel?: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const bandEndX = useTransform(x, (value) => AVATAR_BASE_X + value - 14);

  useEffect(() => {
    if (prefersReducedMotion) {
      x.set(status === "success" ? LAUNCH_OFFSET : status === "loading" ? -18 : 0);
      return;
    }

    if (status === "loading") {
      // Puxado para trás, segurando com uma tremidinha enquanto autentica.
      const controls = animate(x, [-18, -27, -22, -27], {
        duration: 0.9,
        repeat: Infinity,
        ease: "easeInOut",
      });
      return () => controls.stop();
    }

    if (status === "success") {
      // Lançamento rápido com assentamento elástico: total ~0,7s.
      const controls = animate(x, [LAUNCH_OFFSET, LAUNCH_OFFSET - 7, LAUNCH_OFFSET], {
        duration: 0.7,
        times: [0.72, 0.88, 1],
        ease: [0.16, 1, 0.3, 1],
      });
      return () => controls.stop();
    }

    if (status === "error") {
      // Bate na barreira e volta com elástico, sem passar dela.
      const controls = animate(x, [BARRIER_HIT_OFFSET, 72, -12, 0], {
        duration: 0.85,
        times: [0.38, 0.68, 0.88, 1],
        ease: "easeOut",
      });
      return () => controls.stop();
    }

    const controls = animate(x, -Math.min(2, Math.max(0, pullLevel)) * 6, {
      type: "spring",
      stiffness: 260,
      damping: 20,
    });
    return () => controls.stop();
  }, [status, pullLevel, prefersReducedMotion, x]);

  const isSuccess = status === "success";
  const isError = status === "error";

  return (
    <div
      aria-hidden="true"
      data-testid="login-slingshot"
      data-status={status}
      className="relative h-[84px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0a1830]/70"
    >
      <svg viewBox="0 0 320 84" preserveAspectRatio="xMidYMid meet" className="h-full w-full">
        {/* Trilha pontilhada até o cartão */}
        <line x1="104" y1="42" x2="232" y2="42" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />

        {/* Cartão-alvo */}
        <motion.rect
          x="238"
          y="17"
          width="58"
          height="50"
          rx="12"
          fill={isSuccess ? "rgba(124,199,221,0.14)" : "rgba(255,255,255,0.04)"}
          stroke={isSuccess ? "#7cc7dd" : isError ? "rgba(248,113,113,0.55)" : "rgba(255,255,255,0.22)"}
          strokeWidth="1.5"
        />
        {/* Linhas do cartão, como um perfil */}
        <line x1="250" y1="56" x2="284" y2="56" stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round" />
        <line x1="256" y1="63" x2="278" y2="63" stroke="rgba(255,255,255,0.14)" strokeWidth="3" strokeLinecap="round" />

        {/* Barreira translúcida do erro */}
        <motion.rect
          x="227"
          y="11"
          width="7"
          height="62"
          rx="3.5"
          fill="rgba(248,113,113,0.28)"
          stroke="rgba(248,113,113,0.75)"
          strokeWidth="1"
          initial={false}
          animate={{ opacity: isError ? 1 : 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
        />

        {/* Forquilha do estilingue */}
        <path
          d="M54 16 L67 42 L54 68 M67 42 V76"
          fill="none"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Elásticos até a corujinha */}
        <motion.line x1="54" y1="18" x2={bandEndX} y2="36" stroke="#7cc7dd" strokeWidth="2.5" strokeLinecap="round" initial={false} animate={{ opacity: isSuccess ? 0 : 0.85 }} transition={{ duration: 0.2, delay: isSuccess && !prefersReducedMotion ? 0.3 : 0 }} />
        <motion.line x1="54" y1="66" x2={bandEndX} y2="48" stroke="#7cc7dd" strokeWidth="2.5" strokeLinecap="round" initial={false} animate={{ opacity: isSuccess ? 0 : 0.85 }} transition={{ duration: 0.2, delay: isSuccess && !prefersReducedMotion ? 0.3 : 0 }} />

        {/* Corujinha lançada */}
        <motion.g style={{ x }}>
          <circle cx={AVATAR_BASE_X} cy="42" r="19" fill="#10233f" stroke={isError ? "rgba(248,113,113,0.8)" : "#7cc7dd"} strokeWidth="2" />
          <image href={owlIcon} x={AVATAR_BASE_X - 16} y="26" width="32" height="32" preserveAspectRatio="xMidYMid meet" />
        </motion.g>

        {/* Selo de confirmação sobre o cartão */}
        <motion.g
          initial={false}
          animate={{
            opacity: isSuccess ? 1 : 0,
            scale: isSuccess ? 1 : 0.5,
          }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.28,
            delay: isSuccess && !prefersReducedMotion ? 0.48 : 0,
            type: "spring",
            stiffness: 320,
            damping: 18,
          }}
          style={{ originX: "292px", originY: "20px" }}
        >
          <circle cx="292" cy="20" r="11" fill="#7cc7dd" />
          <path d="M286.5 20.5 l4 4 l7-8" fill="none" stroke="#0d1f3c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>
      </svg>
    </div>
  );
}
