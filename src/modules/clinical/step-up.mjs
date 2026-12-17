/**
 * Reforço de autenticação para escopo clínico — Gate G4, opção A (reautenticação recente).
 *
 * A sessão recebe a marcação `Session.clinicalStepUpAt` após o médico confirmar a
 * senha atual. Operações clínicas sensíveis exigem marcação dentro de uma janela
 * curta; caso contrário respondem `STEP_UP_REQUIRED` e a interface solicita a
 * reautenticação. A marcação é por sessão e nunca vem do cliente.
 */

export const CLINICAL_STEP_UP_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
export const CLINICAL_STEP_UP_REQUIRED_CODE = "STEP_UP_REQUIRED";

/**
 * @param {Date | string | null | undefined} stepUpAt
 * @param {Date | string} [now]
 * @returns {boolean}
 */
export function isClinicalStepUpFresh(stepUpAt, now = new Date()) {
  if (!stepUpAt) return false;
  const stepUpTime = stepUpAt instanceof Date ? stepUpAt.getTime() : new Date(stepUpAt).getTime();
  const nowTime = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (Number.isNaN(stepUpTime) || Number.isNaN(nowTime)) return false;
  const age = nowTime - stepUpTime;
  return age >= 0 && age <= CLINICAL_STEP_UP_WINDOW_MS;
}
