/**
 * Funções puras do diretório de pacientes (sem Prisma, sessão ou banco).
 * Permitem testar filtro, busca, ordenação e resumo sem infraestrutura.
 */

export const PATIENT_DIRECTORY_FILTERS = Object.freeze([
  "all",
  "upcoming",
  "no-upcoming",
  "pending",
]);

export const PATIENT_DIRECTORY_SORTS = Object.freeze(["name", "next", "created"]);

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function normalizeDirectoryFilter(value) {
  const clean = typeof value === "string" ? value.trim().toLowerCase() : "";
  return PATIENT_DIRECTORY_FILTERS.includes(clean) ? clean : "all";
}

export function normalizeDirectorySort(value) {
  const clean = typeof value === "string" ? value.trim().toLowerCase() : "";
  return PATIENT_DIRECTORY_SORTS.includes(clean) ? clean : "name";
}

export function normalizePatientQuery(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function foldText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matchesPatientDirectoryFilter(patient, filter) {
  const normalized = normalizeDirectoryFilter(filter);
  if (normalized === "upcoming") return Boolean(patient?.nextAppointment);
  if (normalized === "no-upcoming") return !patient?.nextAppointment;
  if (normalized === "pending") return (patient?.pendingRequestCount ?? 0) > 0;
  return true;
}

export function matchesPatientQuery(patient, rawQuery) {
  const query = foldText(normalizePatientQuery(rawQuery));
  if (!query) return true;
  const haystack = foldText(`${patient?.name ?? ""} ${patient?.email ?? ""}`);
  return haystack.includes(query);
}

function compareNames(a, b) {
  return String(a?.name ?? "").localeCompare(String(b?.name ?? ""), "pt-BR", {
    sensitivity: "base",
  });
}

export function sortPatientDirectory(patients, rawSort) {
  const sort = normalizeDirectorySort(rawSort);
  const copy = [...patients];
  if (sort === "next") {
    copy.sort((a, b) => {
      const aTime = a?.nextAppointment?.startsAt
        ? Date.parse(a.nextAppointment.startsAt)
        : Number.POSITIVE_INFINITY;
      const bTime = b?.nextAppointment?.startsAt
        ? Date.parse(b.nextAppointment.startsAt)
        : Number.POSITIVE_INFINITY;
      if (aTime !== bTime) return aTime - bTime;
      return compareNames(a, b);
    });
    return copy;
  }
  if (sort === "created") {
    copy.sort((a, b) => {
      const aTime = Date.parse(a?.createdAt ?? "");
      const bTime = Date.parse(b?.createdAt ?? "");
      const safeA = Number.isFinite(aTime) ? aTime : 0;
      const safeB = Number.isFinite(bTime) ? bTime : 0;
      if (safeA !== safeB) return safeB - safeA;
      return compareNames(a, b);
    });
    return copy;
  }
  copy.sort(compareNames);
  return copy;
}

export function summarizePatientDirectory(patients, nowMs = Date.now()) {
  const list = Array.isArray(patients) ? patients : [];
  let withUpcoming = 0;
  let withPendingRequest = 0;
  let newLast30Days = 0;

  for (const patient of list) {
    if (patient?.nextAppointment) withUpcoming += 1;
    if ((patient?.pendingRequestCount ?? 0) > 0) withPendingRequest += 1;
    const createdTime = Date.parse(patient?.createdAt ?? "");
    if (Number.isFinite(createdTime) && nowMs - createdTime >= 0 && nowMs - createdTime <= THIRTY_DAYS_MS) {
      newLast30Days += 1;
    }
  }

  return {
    total: list.length,
    withUpcoming,
    withoutUpcoming: list.length - withUpcoming,
    withPendingRequest,
    newLast30Days,
  };
}

export function applyPatientDirectoryQuery(patients, input = {}) {
  const list = Array.isArray(patients) ? patients : [];
  const filter = normalizeDirectoryFilter(input.filter);
  const sort = normalizeDirectorySort(input.sort);
  const query = normalizePatientQuery(input.query);
  const filtered = list.filter(
    (patient) => matchesPatientDirectoryFilter(patient, filter) && matchesPatientQuery(patient, query)
  );
  return sortPatientDirectory(filtered, sort);
}
