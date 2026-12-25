import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import type { AsyncStatus } from "@/lib/motion";
import { PASSWORD_PULL_MAX, passwordPullOffset, passwordTrembleAmplitude } from "@/lib/login-slingshot-pull";
import owlIcon from "@/assets/owl-icon-144.webp";

/**
 * Palco do estilingue do login: forquilha grande, elástico em V deformando
 * junto com a coruja (ou a foto real da sessão), abertura à frente e cartão
 * de perfil do outro lado. Cada caractere da senha puxa para trás com
 * física elástica (overshoot ao digitar e ao apagar); no sucesso real ela é
 * lançada pela abertura até o cartão, que se revela com o selo de
 * verificado; no erro bate no vidro vermelho, racha e ricocheteia de volta.
 *
 * Não simula verificação inexistente: o lançamento só acontece após o
 * sucesso real do envio (RA/e-mail + senha). Com prefers-reduced-motion,
 * mostra o estado direto, sem voo nem tremida.
 */

const AVATAR_BASE_X = 112;
const AVATAR_Y = 66;
const TARGET_X = 289;
const LAUNCH_OFFSET = TARGET_X - AVATAR_BASE_X; // 177
const BARRIER_HIT_OFFSET = 104; // centro em 216, encostando no vidro em 240
const LOADING_PULL = -48;
const MAX_DOTS = 12;
const FORK_TOP = { x: 58, y: 26 };
const FORK_BOTTOM = { x: 58, y: 106 };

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

  // Elástico em V: curvas quadráticas das pontas da forquilha até a bolsa
  // atrás da coruja, deformando junto com a puxada e com a tremida.
  const bandTopD = useTransform([x, y], ([xv, yv]: number[]) => {
    const endX = AVATAR_BASE_X + xv - 20;
    const endY = AVATAR_Y - 12 + yv;
    const ctrlX = (FORK_TOP.x + endX) / 2;
    const ctrlY = (FORK_TOP.y + endY) / 2 + Math.max(0, -xv) * 0.12;
    return `M ${FORK_TOP.x} ${FORK_TOP.y} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;
  });
  const bandBottomD = useTransform([x, y], ([xv, yv]: number[]) => {
    const endX = AVATAR_BASE_X + xv - 20;
    const endY = AVATAR_Y + 12 + yv;
    const ctrlX = (FORK_BOTTOM.x + endX) / 2;
    const ctrlY = (FORK_BOTTOM.y + endY) / 2 - Math.max(0, -xv) * 0.12;
    return `M ${FORK_BOTTOM.x} ${FORK_BOTTOM.y} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;
  });
  // Inclinação e achatamento conforme a tensão; volta ereta ao soltar.
  const rotate = useTransform(x, [LOADING_PULL, 0, LAUNCH_OFFSET], [-11, 0, 0]);
  const scaleX = useTransform(x, [LOADING_PULL, 0, LAUNCH_OFFSET], [0.9, 1, 1.06]);

  const pull = passwordPullOffset(passwordLength);
  const tension = Math.min(1, pull / PASSWORD_PULL_MAX);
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
      const pullControls = animate(x, LOADING_PULL, { type: "spring", stiffness: 280, damping: 16 });
      const trembleControls = animate(y, [0, -2.2, 0, 2.2, 0], {
        duration: 0.4,
        repeat: Infinity,
        ease: "easeInOut",
      });
      return () => {
        pullControls.stop();
        trembleControls.stop();
        y.set(0);
      };
    }

    if (isSuccess) {
      // Lançamento rápido pela abertura, aterrissagem com assentamento.
      y.set(0);
      const controls = animate(x, [LAUNCH_OFFSET + 12, LAUNCH_OFFSET - 8, LAUNCH_OFFSET], {
        duration: 0.78,
        times: [0.62, 0.84, 1],
        ease: [0.16, 1, 0.3, 1],
      });
      return () => controls.stop();
    }

    if (isError) {
      // Voo curto, impacto no vidro vermelho e ricochete de volta.
      y.set(0);
      const controls = animate(x, [BARRIER_HIT_OFFSET, 74, -18, -pull], {
        duration: 0.9,
        times: [0.34, 0.62, 0.84, 1],
        ease: "easeOut",
      });
      return () => controls.stop();
    }

    // Digitação: spring com overshoot até a puxada atual; apagar solta de
    // volta com o mesmo elástico. Tremida cresce com a tensão.
    const pullControls = animate(x, -pull, { type: "spring", stiffness: 260, damping: 14, mass: 0.9 });
    const amplitude = passwordTrembleAmplitude(passwordLength);
    const trembleControls = amplitude > 0
      ? animate(y, [0, -amplitude, 0, amplitude, 0], {
          duration: 0.5,
          repeat: Infinity,
          ease: "easeInOut",
        })
      : animate(y, 0, { duration: 0.12 });
    return () => {
      pullControls.stop();
      trembleControls.stop();
      if (amplitude === 0) y.set(0);
    };
  }, [status, isSuccess, isError, pull, passwordLength, prefersReducedMotion, x, y]);

  return (
    <div
      aria-hidden="true"
      data-testid="login-slingshot"
      data-status={status}
      data-password-length={passwordLength}
      className="relative h-[160px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0a1830]/70"
    >
      <svg viewBox="0 0 340 160" preserveAspectRatio="xMidYMid meet" className="h-full w-full">
        <defs>
          <clipPath id="login-slingshot-avatar-clip">
            <circle cx={AVATAR_BASE_X} cy={AVATAR_Y} r="22" />
          </clipPath>
        </defs>

        {/* Trajetória pontilhada em arco até o cartão */}
        <path
          d={`M 140 ${AVATAR_Y} Q 196 ${AVATAR_Y - 26} 248 ${AVATAR_Y}`}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="2"
          strokeDasharray="2 7"
          strokeLinecap="round"
        />

        {/* Abertura: anel por onde a coruja passa no lançamento */}
        <circle
          cx="228"
          cy={AVATAR_Y}
          r="31"
          fill="none"
          stroke={isSuccess ? "#7cc7dd" : "rgba(255,255,255,0.2)"}
          strokeWidth="2"
          strokeDasharray="5 6"
          strokeLinecap="round"
        />

        {/* Pontinhos da senha: um por caractere, até o teto visual */}
        {Array.from({ length: MAX_DOTS }, (_, index) => (
          <circle
            key={index}
            cx={118 + index * 11}
            cy="142"
            r="3"
            fill={index < dots ? "#7cc7dd" : "rgba(255,255,255,0.14)"}
          />
        ))}

        {/* Cartão de perfil do outro lado, revelado no sucesso */}
        <motion.g
          initial={false}
          animate={
            isSuccess && !prefersReducedMotion
              ? { scale: [1, 1.05, 1] }
              : { scale: 1 }
          }
          transition={{ duration: 0.55, delay: isSuccess ? 0.45 : 0, ease: "easeOut" }}
          style={{ originX: "289px", originY: "70px" }}
        >
          <rect
            x="252"
            y="26"
            width="74"
            height="88"
            rx="14"
            fill={isSuccess ? "rgba(124,199,221,0.16)" : "rgba(255,255,255,0.04)"}
            stroke={isSuccess ? "#7cc7dd" : isError ? "rgba(248,113,113,0.55)" : "rgba(255,255,255,0.22)"}
            strokeWidth="1.8"
          />
          <text
            x="289"
            y="96"
            textAnchor="middle"
            fontSize="9"
            fontWeight="600"
            fill={isSuccess ? "rgba(238,244,251,0.95)" : "rgba(255,255,255,0.42)"}
          >
            {cardName.length > 14 ? `${cardName.slice(0, 13)}…` : cardName}
          </text>
          <line x1="272" y1="104" x2="306" y2="104" stroke="rgba(255,255,255,0.16)" strokeWidth="3.5" strokeLinecap="round" />
        </motion.g>

        {/* Vidro translúcido avermelhado do erro, com rachadura no impacto */}
        <motion.g
          initial={false}
          animate={{ opacity: isError ? 1 : 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
        >
          <rect x="240" y="18" width="8" height="96" rx="4" fill="rgba(248,113,113,0.3)" stroke="rgba(248,113,113,0.8)" strokeWidth="1.2" />
          <motion.path
            d="M244 66 l-9 -14 M244 66 l10 -9 M244 66 l-11 6 M244 66 l9 13 M244 66 l-4 18 M235 52 l7 4 M254 57 l-6 5"
            fill="none"
            stroke="rgba(255,220,220,0.9)"
            strokeWidth="1.4"
            strokeLinecap="round"
            initial={false}
            animate={{ opacity: isError ? 1 : 0 }}
            transition={{ duration: 0.12, delay: isError && !prefersReducedMotion ? 0.3 : 0 }}
          />
        </motion.g>

        {/* Forquilha grande do estilingue */}
        <path
          d={`M ${FORK_TOP.x} ${FORK_TOP.y} L 74 ${AVATAR_Y} L ${FORK_BOTTOM.x} ${FORK_BOTTOM.y} M 74 ${AVATAR_Y} V 146`}
          fill="none"
          stroke="rgba(255,255,255,0.6)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={FORK_TOP.x} cy={FORK_TOP.y} r="5" fill="#7cc7dd" />
        <circle cx={FORK_BOTTOM.x} cy={FORK_BOTTOM.y} r="5" fill="#7cc7dd" />

        {/* Elástico em V deformando junto; some no lançamento */}
        <motion.path d={bandTopD} fill="none" stroke="#7cc7dd" strokeWidth={2.6 + tension * 2} strokeLinecap="round" initial={false} animate={{ opacity: isSuccess ? 0 : 0.9 }} transition={{ duration: 0.18, delay: isSuccess && !prefersReducedMotion ? 0.22 : 0 }} />
        <motion.path d={bandBottomD} fill="none" stroke="#7cc7dd" strokeWidth={2.6 + tension * 2} strokeLinecap="round" initial={false} animate={{ opacity: isSuccess ? 0 : 0.9 }} transition={{ duration: 0.18, delay: isSuccess && !prefersReducedMotion ? 0.22 : 0 }} />

        {/* Rastro do lançamento */}
        {[0, 1, 2].map((index) => (
          <motion.circle
            key={index}
            cy={AVATAR_Y}
            r={16 - index * 4}
            fill="rgba(124,199,221,0.35)"
            initial={false}
            animate={
              isSuccess && !prefersReducedMotion
                ? { cx: [AVATAR_BASE_X, TARGET_X - 30 - index * 26], opacity: [0, 0.7, 0] }
                : { opacity: 0 }
            }
            transition={{ duration: 0.55, delay: index * 0.06, ease: "easeOut" }}
          />
        ))}

        {/* Coruja (ou foto real da sessão no sucesso) na bolsa do elástico */}
        <motion.g style={{ x, y, rotate, scaleX, originX: `${AVATAR_BASE_X}px`, originY: `${AVATAR_Y}px` }}>
          <circle cx={AVATAR_BASE_X} cy={AVATAR_Y} r="24" fill="#10233f" stroke={isError ? "rgba(248,113,113,0.85)" : "#7cc7dd"} strokeWidth="2.4" />
          {showPhoto ? (
            <image
              href={profilePhotoUrl}
              x={AVATAR_BASE_X - 22}
              y={AVATAR_Y - 22}
              width="44"
              height="44"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#login-slingshot-avatar-clip)"
            />
          ) : (
            <image href={owlIcon} x={AVATAR_BASE_X - 20} y={AVATAR_Y - 20} width="40" height="40" preserveAspectRatio="xMidYMid meet" />
          )}
        </motion.g>

        {/* Selo de verificado surgindo com pop sobre o cartão */}
        <motion.g
          initial={false}
          animate={{
            opacity: isSuccess ? 1 : 0,
            scale: isSuccess ? 1 : 0.4,
          }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.3,
            delay: isSuccess && !prefersReducedMotion ? 0.58 : 0,
            type: "spring",
            stiffness: 340,
            damping: 15,
          }}
          style={{ originX: "322px", originY: "30px" }}
        >
          <circle cx="322" cy="30" r="13" fill="#7cc7dd" />
          <path d="M315.5 30.5 l4.5 4.5 l8-9" fill="none" stroke="#0d1f3c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>
      </svg>
    </div>
  );
}
