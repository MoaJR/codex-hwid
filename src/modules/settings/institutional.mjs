export const PROFESSIONAL_TITLE_MODES = Object.freeze({
  PSYCHIATRIST: "PSYCHIATRIST",
  POSTGRAD_PSYCHIATRY: "POSTGRAD_PSYCHIATRY",
});

const VALID_MODES = new Set(Object.values(PROFESSIONAL_TITLE_MODES));

export function normalizeOptionalText(raw, maxLength = 2400) {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
}

export function splitSafeParagraphs(raw) {
  const normalized = normalizeOptionalText(raw, 4000);
  if (!normalized) return [];
  return normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function isValidInstitutionalEmail(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function formatPhoneHref(phone) {
  if (typeof phone !== "string") return null;
  const hasPlus = phone.trim().startsWith("+");
  const digits = phone.replace(/\D+/g, "");
  if (digits.length < 8 || digits.length > 18) return null;
  return `tel:${hasPlus ? "+" : ""}${digits}`;
}

export function resolveProfessionalPresentation(rawMode) {
  const mode =
    typeof rawMode === "string" && VALID_MODES.has(rawMode)
      ? rawMode
      : PROFESSIONAL_TITLE_MODES.PSYCHIATRIST;

  if (mode === PROFESSIONAL_TITLE_MODES.POSTGRAD_PSYCHIATRY) {
    return {
      mode: PROFESSIONAL_TITLE_MODES.POSTGRAD_PSYCHIATRY,
      titleLabel: "Pós Graduado em Psiquiatria",
      portraitSubtitle: "Médico — Pós Graduado em Psiquiatria",
      heroEyebrow: "Saúde mental • Escuta e ciência",
      heroHeading:
        "Cuidado em saúde mental com acolhimento, clareza diagnóstica e rigor científico",
      portraitBadge: "Presencial e telemedicina",
      footerBio:
        "Cuidado médico em saúde mental individualizado, pautado por escuta atenta, rigor científico e respeito à singularidade de cada paciente.",
      showsRqePublicly: false,
    };
  }

  return {
    mode: PROFESSIONAL_TITLE_MODES.PSYCHIATRIST,
    titleLabel: "Psiquiatra",
    portraitSubtitle: "Médico — Psiquiatra",
    heroEyebrow: "Psiquiatria clínica • Escuta e ciência",
    heroHeading:
      "Cuidado psiquiátrico com acolhimento, clareza diagnóstica e rigor científico",
    portraitBadge: "Presencial e telepsiquiatria",
    footerBio:
      "Cuidado psiquiátrico individualizado, pautado por escuta atenta, rigor científico e respeito à singularidade de cada paciente.",
    showsRqePublicly: true,
  };
}

export function normalizeInstitutionalSettingsInput(input) {
  const raw = input && typeof input === "object" ? input : {};
  const presentation = resolveProfessionalPresentation(raw.professionalTitleMode);
  const contactEmail = normalizeOptionalText(raw.contactEmail, 180);
  const lgpdContactEmail = normalizeOptionalText(raw.lgpdContactEmail, 180);

  return {
    professionalTitleMode: presentation.mode,
    crm: normalizeOptionalText(raw.crm, 60),
    rqe: normalizeOptionalText(raw.rqe, 60),
    biography: normalizeOptionalText(raw.biography, 2400),
    contactEmail: contactEmail ? contactEmail.toLowerCase() : null,
    contactPhone: normalizeOptionalText(raw.contactPhone, 60),
    clinicAddress: normalizeOptionalText(raw.clinicAddress, 400),
    serviceHours: normalizeOptionalText(raw.serviceHours, 300),
    lgpdContactEmail: lgpdContactEmail ? lgpdContactEmail.toLowerCase() : null,
    lgpdControllerName: normalizeOptionalText(raw.lgpdControllerName, 160),
  };
}

export function buildPublicInstitutionalView(record, defaults = {}) {
  const safe = record && typeof record === "object" ? record : {};
  const presentation = resolveProfessionalPresentation(safe.professionalTitleMode);

  const crm = normalizeOptionalText(safe.crm, 60);
  const savedRqe = normalizeOptionalText(safe.rqe, 60);
  const publicRqe = presentation.showsRqePublicly ? savedRqe : null;

  let credentialsLine = null;
  if (crm && publicRqe) {
    credentialsLine = `${crm} • ${publicRqe}`;
  } else if (crm) {
    credentialsLine = crm;
  } else if (publicRqe) {
    credentialsLine = publicRqe;
  }

  const biographyParagraphs = splitSafeParagraphs(safe.biography);
  const hasConfirmedCredentials = Boolean(
    crm || publicRqe || biographyParagraphs.length > 0
  );

  const rawContactEmail = normalizeOptionalText(safe.contactEmail, 180);
  const contactEmail = rawContactEmail ? rawContactEmail.toLowerCase() : null;
  const contactPhone = normalizeOptionalText(safe.contactPhone, 60);
  const contactPhoneHref = formatPhoneHref(contactPhone);
  const addressLines = splitSafeParagraphs(safe.clinicAddress);
  const hoursLines = splitSafeParagraphs(safe.serviceHours);
  const hasConfirmedContact = Boolean(
    contactEmail || contactPhone || addressLines.length > 0 || hoursLines.length > 0
  );

  const rawLgpdEmail = normalizeOptionalText(safe.lgpdContactEmail, 180);
  const lgpdContactEmail = rawLgpdEmail ? rawLgpdEmail.toLowerCase() : null;
  const lgpdControllerName =
    normalizeOptionalText(safe.lgpdControllerName, 160) ??
    defaults.name ??
    "Dr. Douglas Vaz";
  const hasConfirmedLgpdChannel = Boolean(lgpdContactEmail);

  const completedCount = [
    hasConfirmedCredentials,
    hasConfirmedContact,
    hasConfirmedLgpdChannel,
  ].filter(Boolean).length;

  return {
    professionalTitleMode: presentation.mode,
    titleLabel: presentation.titleLabel,
    portraitSubtitle: presentation.portraitSubtitle,
    heroEyebrow: presentation.heroEyebrow,
    heroHeading: presentation.heroHeading,
    portraitBadge: presentation.portraitBadge,
    footerBio: presentation.footerBio,
    showsRqePublicly: presentation.showsRqePublicly,
    crm,
    publicRqe,
    credentialsLine,
    biographyParagraphs,
    hasConfirmedCredentials,
    contact: {
      email: contactEmail,
      phone: contactPhone,
      phoneHref: contactPhoneHref,
      addressLines,
      hoursLines,
      hasConfirmedContact,
    },
    lgpd: {
      controllerName: lgpdControllerName,
      contactEmail: lgpdContactEmail,
      hasConfirmedChannel: hasConfirmedLgpdChannel,
    },
    completion: {
      credentialsReady: hasConfirmedCredentials,
      contactReady: hasConfirmedContact,
      lgpdReady: hasConfirmedLgpdChannel,
      completedCount,
      totalCount: 3,
    },
  };
}
