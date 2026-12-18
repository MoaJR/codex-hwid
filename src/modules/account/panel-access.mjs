import { ROLES, normalizeRoles } from "../access/policy.mjs";

/**
 * Canonical module definitions across both authenticated experiences:
 * - "professional": Painel profissional (Dr. Douglas Vaz Médico+Admin unificado, ou Secretaria)
 * - "patient": Portal do paciente (experiência separada e restrita ao titular)
 *
 * IMPORTANT: `implemented` controls whether a module actually exists in code.
 * Modules with `implemented: false` are NEVER exposed in menus or overview cards,
 * enforcing `.clinerules/CLINE_START.md` ("Não criar telas para módulos inexistentes").
 */
export const PANEL_MODULES = Object.freeze([
  {
    id: "overview",
    experience: "shared",
    group: "Geral",
    patientGroup: "Meu espaço",
    title: "Visão geral",
    patientTitle: "Início",
    shortTitle: "Início",
    description: "Resumo operacional dos módulos habilitados para sua conta.",
    patientDescription: "Resumo acolhedor da sua área pessoal e atalhos principais.",
    href: "/painel",
    icon: "home",
    roles: [ROLES.DOCTOR, ROLES.ADMIN, ROLES.SECRETARY, ROLES.PATIENT],
    mobilePriority: 1,
    implemented: true,
  },
  {
    id: "schedule",
    experience: "professional",
    group: "Atendimento",
    title: "Agenda",
    shortTitle: "Agenda",
    description: "Disponibilidade, consultas confirmadas e solicitações de horário.",
    href: "/painel/agenda",
    icon: "calendar",
    roles: [ROLES.DOCTOR, ROLES.SECRETARY],
    mobilePriority: 2,
    implemented: true,
  },
  {
    id: "patients",
    experience: "professional",
    group: "Atendimento",
    title: "Pacientes",
    shortTitle: "Pacientes",
    description:
      "Cadastro, busca, ficha operacional, histórico de consultas e agendamento do paciente.",
    href: "/painel/pacientes",
    icon: "patients",
    roles: [ROLES.DOCTOR, ROLES.SECRETARY],
    mobilePriority: 3,
    implemented: true,
  },
  {
    id: "records",
    experience: "professional",
    group: "Atendimento",
    title: "Prontuários",
    shortTitle: "Prontuários",
    description:
      "Prontuário eletrônico criptografado do médico responsável, com finalização imutável e adendos.",
    href: "/painel/prontuarios",
    icon: "record",
    roles: [ROLES.DOCTOR],
    mobilePriority: null, // Acesso exclusivo do médico; permanece no drawer mobile
    implemented: true,
  },
  {
    id: "issued-documents",
    experience: "professional",
    group: "Atendimento",
    title: "Documentos emitidos",
    shortTitle: "Documentos",
    description:
      "Receita simples, atestado, pedido de exames e laudo preenchidos e impressos pelo médico responsável, sem assinatura eletrônica.",
    href: "/painel/documentos-emitidos",
    icon: "prescription",
    roles: [ROLES.DOCTOR],
    mobilePriority: null, // Exclusivo do médico; permanece no drawer mobile
    implemented: true,
  },
  {
    id: "content",
    experience: "professional",
    group: "Conteúdo e presença",
    title: "Conteúdos",
    shortTitle: "Conteúdos",
    description: "Artigos educativos, revisão clínica e publicação no blog.",
    href: "/painel/conteudos",
    icon: "article",
    roles: [ROLES.DOCTOR, ROLES.ADMIN],
    mobilePriority: 4,
    implemented: true,
  },
  {
    id: "admin",
    experience: "professional",
    group: "Gestão",
    title: "Administração",
    shortTitle: "Gestão",
    description: "Indicadores editoriais e configurações institucionais sem dados clínicos.",
    href: "/painel/administracao",
    icon: "sliders",
    roles: [ROLES.ADMIN],
    mobilePriority: null, // Never placed in mobile bottom bar
    implemented: true,
  },
  {
    id: "patient",
    experience: "patient",
    group: "Meu acompanhamento",
    patientGroup: "Meu acompanhamento",
    title: "Meus atendimentos",
    patientTitle: "Meus atendimentos",
    shortTitle: "Agenda",
    description: "Seus próximos horários, solicitações e histórico.",
    patientDescription: "Consulte seus próprios horários e acompanhe solicitações.",
    href: "/painel/acompanhamento",
    icon: "calendar",
    roles: [ROLES.PATIENT],
    mobilePriority: 2,
    implemented: true,
  },
  {
    id: "documents",
    experience: "patient",
    group: "Meu acompanhamento",
    patientGroup: "Meu acompanhamento",
    title: "Meus documentos",
    patientTitle: "Meus documentos",
    shortTitle: "Documentos",
    description:
      "Cofre privado de exames e documentos enviados pelo próprio paciente, com download autenticado.",
    patientDescription:
      "Envie e baixe com segurança seus exames e documentos pessoais de saúde.",
    href: "/painel/documentos",
    icon: "documents",
    roles: [ROLES.PATIENT],
    mobilePriority: 3,
    implemented: true,
  },
  {
    id: "support-contacts",
    experience: "patient",
    group: "Meu acompanhamento",
    patientGroup: "Meu acompanhamento",
    title: "Contatos de apoio",
    patientTitle: "Contatos de apoio",
    shortTitle: "Contatos",
    description:
      "Contatos de apoio informados pelo próprio paciente, com consentimento registrado e revogável.",
    patientDescription:
      "Informe contatos de apoio para situações de cuidado e segurança, com consentimento que você pode revogar.",
    href: "/painel/contatos-apoio",
    icon: "support",
    roles: [ROLES.PATIENT],
    mobilePriority: null, // Permanece no drawer mobile; barra inferior segue Início/Agenda/Documentos
    implemented: true,
  },
  {
    id: "account",
    experience: "shared",
    group: "Conta",
    patientGroup: "Minha conta",
    title: "Minha conta e segurança",
    patientTitle: "Minha conta e segurança",
    shortTitle: "Conta",
    description: "Dados de identificação, troca de senha e encerramento de outras sessões.",
    patientDescription: "Proteja sua senha e gerencie os acessos ativos da sua conta.",
    href: "/painel/conta",
    icon: "shield",
    roles: [ROLES.DOCTOR, ROLES.ADMIN, ROLES.SECRETARY, ROLES.PATIENT],
    mobilePriority: 4,
    implemented: true,
  },
]);

/**
 * Resolves which authenticated experience shell applies to the user's persisted roles.
 * Staff roles always render the unified Professional Panel; pure PATIENT renders Patient Portal.
 * @param {unknown} rawRoles
 * @returns {"professional" | "patient" | null}
 */
export function experienceForRoles(rawRoles) {
  const roles = normalizeRoles(rawRoles);
  if (roles.length === 0) return null;
  if (
    roles.includes(ROLES.DOCTOR) ||
    roles.includes(ROLES.ADMIN) ||
    roles.includes(ROLES.SECRETARY)
  ) {
    return "professional";
  }
  if (roles.includes(ROLES.PATIENT)) {
    return "patient";
  }
  return null;
}

/**
 * Produces the UI profile descriptor without ever offering a "Doctor/Admin" role switcher.
 * @param {unknown} rawRoles
 */
export function profileForRoles(rawRoles) {
  const roles = normalizeRoles(rawRoles);
  const hasDoctor = roles.includes(ROLES.DOCTOR);
  const hasAdmin = roles.includes(ROLES.ADMIN);
  const hasSecretary = roles.includes(ROLES.SECRETARY);
  const hasPatient = roles.includes(ROLES.PATIENT);

  if (hasDoctor) {
    return {
      experience: "professional",
      id: "titular",
      panelTitle: "Painel profissional",
      brandSubtitle: "Consultório Dr. Douglas Vaz",
      badgeLabel: hasAdmin ? "Médico e administrador" : "Médico titular",
    };
  }

  if (hasAdmin) {
    return {
      experience: "professional",
      id: "admin",
      panelTitle: "Painel profissional",
      brandSubtitle: "Gestão institucional",
      badgeLabel: "Administração",
    };
  }

  if (hasSecretary) {
    return {
      experience: "professional",
      id: "secretary",
      panelTitle: "Painel profissional",
      brandSubtitle: "Recepção e agenda",
      badgeLabel: "Secretaria",
    };
  }

  if (hasPatient) {
    return {
      experience: "patient",
      id: "patient",
      panelTitle: "Portal do paciente",
      brandSubtitle: "Dr. Douglas Vaz",
      badgeLabel: "Área do paciente",
    };
  }

  return null;
}

/**
 * Returns the deduplicated list of modules authorized for `rawRoles`.
 * By default returns ONLY `implemented: true` modules so no nonexistent screens appear.
 *
 * @param {unknown} rawRoles
 * @param {{ includeUnimplemented?: boolean }} [options]
 */
export function modulesForRoles(rawRoles, options = {}) {
  const roles = normalizeRoles(rawRoles);
  const experience = experienceForRoles(roles);
  if (!experience) return [];

  const includeUnimplemented = options.includeUnimplemented === true;

  return PANEL_MODULES.filter((mod) => {
    if (!includeUnimplemented && !mod.implemented) return false;
    if (mod.experience !== "shared" && mod.experience !== experience) return false;
    return mod.roles.some((allowedRole) => roles.includes(allowedRole));
  }).map((mod) => ({
    id: mod.id,
    group: experience === "patient" && mod.patientGroup ? mod.patientGroup : mod.group,
    title: experience === "patient" && mod.patientTitle ? mod.patientTitle : mod.title,
    shortTitle: mod.shortTitle,
    description:
      experience === "patient" && mod.patientDescription
        ? mod.patientDescription
        : mod.description,
    href: mod.href,
    icon: mod.icon,
    mobilePriority: mod.mobilePriority,
    implemented: mod.implemented,
  }));
}

/**
 * Groups authorized modules by section label preserving canonical order and zero duplicates.
 * @param {unknown} rawRoles
 * @param {{ includeUnimplemented?: boolean }} [options]
 */
export function navigationForRoles(rawRoles, options = {}) {
  const modules = modulesForRoles(rawRoles, options);
  /** @type {Array<{ label: string, items: typeof modules }>} */
  const groups = [];
  const byLabel = new Map();

  for (const item of modules) {
    let group = byLabel.get(item.group);
    if (!group) {
      group = { label: item.group, items: [] };
      byLabel.set(item.group, group);
      groups.push(group);
    }
    group.items.push(item);
  }

  return groups;
}

/**
 * Computes mobile bottom navigation items (up to 3 frequent destinations; admin never included).
 * @param {unknown} rawRoles
 * @param {{ includeUnimplemented?: boolean }} [options]
 */
export function mobileNavigationForRoles(rawRoles, options = {}) {
  const allModules = modulesForRoles(rawRoles, options);
  const eligible = allModules
    .filter((m) => typeof m.mobilePriority === "number" && m.id !== "admin")
    .sort((a, b) => (a.mobilePriority ?? 99) - (b.mobilePriority ?? 99));

  const items = eligible.slice(0, 3);
  const hasMore = allModules.length > items.length;
  return { items, hasMore };
}

/**
 * Resolves the active section title for the mobile topbar and aria-current matching.
 * Exact `/painel` matches only `/painel`; nested routes match the most specific prefix.
 *
 * @param {string} pathname
 * @param {unknown} rawRoles
 * @param {{ includeUnimplemented?: boolean }} [options]
 */
export function sectionForPath(pathname, rawRoles, options = {}) {
  const cleanPath = (pathname || "/painel").split("?")[0].replace(/\/+$/, "") || "/painel";
  const modules = modulesForRoles(rawRoles, options);
  const profile = profileForRoles(rawRoles);
  const fallbackTitle = profile?.panelTitle ?? "Painel";

  let bestMatch = null;
  for (const mod of modules) {
    if (mod.href === "/painel") {
      if (cleanPath === "/painel") {
        bestMatch = mod;
        break;
      }
      continue;
    }
    if (cleanPath === mod.href || cleanPath.startsWith(`${mod.href}/`)) {
      if (!bestMatch || mod.href.length > bestMatch.href.length) {
        bestMatch = mod;
      }
    }
  }

  return {
    activeId: bestMatch?.id ?? null,
    title: bestMatch?.title ?? fallbackTitle,
    shortTitle: bestMatch?.shortTitle ?? fallbackTitle,
  };
}
