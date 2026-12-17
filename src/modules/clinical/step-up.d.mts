export const CLINICAL_STEP_UP_WINDOW_MS: 900000;
export const CLINICAL_STEP_UP_REQUIRED_CODE: "STEP_UP_REQUIRED";

export function isClinicalStepUpFresh(
  stepUpAt: Date | string | null | undefined,
  now?: Date | string
): boolean;
