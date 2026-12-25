import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import type { AsyncStatus } from "@/lib/motion";
import { PASSWORD_PULL_MAX, passwordPullOffset, passwordTrembleAmplitude } from "@/lib/login-slingshot-pull";
import owlIcon from "@/assets/owl-icon-144.webp";

/**
 * Microinteração própria do login, inspirada na ideia de um estilingue:
 * cada caractere digitado na senha puxa a corujinha da Academy para trás
 * pelo elástico (apagar solta de volta, na mesma proporção). Ao enviar,
 * a autenticação real roda com o elástico esticado e tremendo; no sucesso
 * ela é lançada pela abertura até o cartão de perfil com o selo de
 * verificado e, no erro, bate num vidro translúcido avermelhado e volta.
 *
 * Não simula verificação inexistente: o lançamento só acontece após o
 * sucesso real do envio (RA/e-mail + senha). Com prefers-reduced-motion,
 * mostra o estado direto, sem voo nem tremida — a puxada da digitação
 * vira posição imediata, sem animação.
 */

const AVATAR_BASE_X = 92;
const TARGET_X = 262;
const LAUNCH_OFFSET = TARGET_X - AVATAR_BASE_X; // 170
const BARRIER_HIT_OFFSET = 118; // centro em 210, encostando no vidro em 227
const LOADING_PULL = -40;
const MAX_DOTS = 12;

export function LoginSlingshot({
  status,
  passwordLength = 0,
  profileName,
  profilePhotoUrl,
}: {
  status: AsyncStatus;
  /** Caracteres da senha: cada um puxa o elástico um pouco mais. */
  passwordLength?: number;
  /** Nome real da sessão, mostrado no cartão após o sucesso. */
  profileName?: string;
  /** Foto real da sessão (https), lançada no lugar da coruja no sucesso. */
  profilePhotoUrl?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const bandEndX = useTransform(x, (value) => AVATAR_BASE_X + value - 14);
  const bandEndYTop = useTransform(y, (value) => 36 + value);
  const bandEndYBottom = useTransform(y, (value) => 48 + value);

  const pull = passwordPullOffset(passwordLength);
  const tension = pull / PASSWORD_PULL_MAX;
  const isSuccess = status === "success";
  const isError = status === "error";
  const showPhoto = isSuccess && Boolean(profilePhotoUrl);
  const cardName = isSuccess && profileName ? profileName : "Academy";
  const dots = Math.min(MAX_DOTS, Math.max(0, passwordLength));

  useEffect(() => {
    if (prefersReducedMotion) {
      y.set(0);
      x.set(isSuccess ? LAUNCH_OFFSET : status === "loading" ? LOADING_PULL : -pull);
      return;
    }

    if (status === "loading") {
      // Elástico no limite, tremendo enquanto a autenticação real roda.
      const pullControls = animate(x, LOADING_PULL, { type: "spring", stiffness: 300, damping: 22 });
      const trembleControls = animate(y, [0, -1.6, 0, 1.6, 0], {
        duration: 0.45,
        repeat: Infinity,
        ease: "easeInOut",
      });
      return () => {
        pullControls.stop();
        trembleControls.stop();
      };
    }

    if (isSuccess) {
      // Lançamento rápido com assentamento elástico: total ~0,7s.
      y.set(0);
      const controls = animate(x, [LAUNCH_OFFSET, LAUNCH_OFFSET - 7, LAUNCH_OFFSET], {
        duration: 0.7,
        times: [0.72, 0.88, 1],
        ease: [0.16, 1, 0.3, 1],
      });
      return () => controls.stop();
    }

    if (isError) {
      // Bate no vidro avermelhado e volta com elástico, sem passar dele.
      y.set(0);
      const controls = animate(x, [BARRIER_HIT_OFFSET, 66, -12, -pull], {
        duration: 0.85,
        times: [0.38, 0.68, 0.88, 1],
        ease: "easeOut",
      });
      return () => controls.stop();
    }

    // Digitação: spring até a puxada do comprimento atual; apagar solta
    // de volta proporcionalmente. Tremida leve conforme a tensão cresce.
    const pullControls = animate(x, -pull, { type: "spring", stiffness: 320, damping: 21 });
    const amplitude = passwordTrembleAmplitude(passwordLength);
    const trembleControls = amplitude > 0
      ? animate(y, [0, -amplitude, 0, amplitude, 0], {
          duration: 0.55,
          repeat: Infinity,
          ease: "easeInOut",
        })
      : animate(y, 0, { duration: 0.15 });
    return () => {
      pullControls.stop();
      trembleControls.stop();
    };
  }, [status, isSuccess, isError, pull, passwordLength, prefersReducedMotion, x, y]);

  return (
    <div
      aria-hidden="true"
      data-testid="login-slingshot"
      data-status={status}
      data-password-length={passwordLength}
      className="relative h-[84px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0a1830]/70"
    >
      <svg viewBox="0 0 320 84" preserveAspectRatio="xMidYMid meet" className="h-full w-full">
        <defs>
          <clipPath id="login-slingshot-avatar-clip">
            <circle cx={AVATAR_BASE_X} cy="42" r="17" />
          </clipPath>
        </defs>

        {/* Trilha pontilhada até o cartão */}
        <line x1="112" y1="42" x2="232" y2="42" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />

        {/* Pontinhos da senha: um por caractere, até o teto visual */}
        {Array.from({ length: MAX_DOTS }, (_, index) => (
          <circle
            key={index}
            cx={118 + index * 9.5}
            cy="74"
            r="2.4"
            fill={index < dots ? "#7cc7dd" : "rgba(255,255,255,0.14)"}
          />
        ))}

        {/* Cartão de perfil-alvo */}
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
        {/* Nome no cartão: real da sessão no sucesso, Academy antes disso */}
        <text
          x="267"
          y="58"
          textAnchor="middle"
          fontSize="7.5"
          fontWeight="600"
          fill={isSuccess ? "rgba(238,244,251,0.92)" : "rgba(255,255,255,0.4)"}
        >
          {cardName.length > 13 ? `${cardName.slice(0, 12)}…` : cardName}
        </text>
        <line x1="256" y1="63" x2="278" y2="63" stroke="rgba(255,255,255,0.14)" strokeWidth="3" strokeLinecap="round" />

        {/* Vidro translúcido avermelhado do erro */}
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
        {/* Elásticos até a corujinha: engrossam conforme a senha estica */}
        <motion.line x1="54" y1="18" x2={bandEndX} y2={bandEndYTop} stroke="#7cc7dd" strokeWidth={2.2 + tension * 1.6} strokeLinecap="round" initial={false} animate={{ opacity: isSuccess ? 0 : 0.85 }} transition={{ duration: 0.2, delay: isSuccess && !prefersReducedMotion ? 0.3 : 0 }} />
        <motion.line x1="54" y1="66" x2={bandEndX} y2={bandEndYBottom} stroke="#7cc7dd" strokeWidth={2.2 + tension * 1.6} strokeLinecap="round" initial={false} animate={{ opacity: isSuccess ? 0 : 0.85 }} transition={{ duration: 0.2, delay: isSuccess && !prefersReducedMotion ? 0.3 : 0 }} />

        {/* Corujinha (ou foto real da sessão no sucesso) lançada */}
        <motion.g style={{ x, y }}>
          <circle cx={AVATAR_BASE_X} cy="42" r="19" fill="#10233f" stroke={isError ? "rgba(248,113,113,0.8)" : "#7cc7dd"} strokeWidth="2" />
          {showPhoto ? (
            <image
              href={profilePhotoUrl}
              x={AVATAR_BASE_X - 17}
              y="25"
              width="34"
              height="34"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#login-slingshot-avatar-clip)"
            />
          ) : (
            <image href={owlIcon} x={AVATAR_BASE_X - 16} y="26" width="32" height="32" preserveAspectRatio="xMidYMid meet" />
          )}
        </motion.g>

        {/* Selo de verificado sobre o cartão */}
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
