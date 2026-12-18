import test from "node:test";
import assert from "node:assert/strict";
import { canAccess, evaluateAccess, PERMISSIONS, ROLES } from "../src/modules/access/policy.mjs";

test("deny by default for anonymous, empty roles, or unknown permissions", () => {
  assert.equal(canAccess(null, PERMISSIONS.PANEL_ACCESS), false);
  assert.equal(canAccess({ userId: "", roles: [ROLES.DOCTOR] }, PERMISSIONS.PANEL_ACCESS), false);
  assert.equal(canAccess({ userId: "u1", roles: [] }, PERMISSIONS.PANEL_ACCESS), false);
  assert.equal(canAccess({ userId: "u1", roles: ["SUPERUSER"] }, PERMISSIONS.PANEL_ACCESS), false);
  assert.equal(
    evaluateAccess({ userId: "u1", roles: [ROLES.DOCTOR] }, "nonexistent.permission").allowed,
    false
  );
});

test("titular holding DOCTOR + ADMIN gets union of capabilities without implicit ADMIN clinical inheritance", () => {
  const titular = { userId: "douglas-id", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const isolatedAdmin = { userId: "admin-only", roles: [ROLES.ADMIN] };

  assert.equal(canAccess(titular, PERMISSIONS.PROFESSIONAL_PANEL), true);
  assert.equal(canAccess(titular, PERMISSIONS.CONTENT_WRITE), true);
  assert.equal(canAccess(titular, PERMISSIONS.CONTENT_PUBLISH), true);
  assert.equal(canAccess(titular, PERMISSIONS.SETTINGS_MANAGE), true);
  assert.equal(
    canAccess(titular, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: "douglas-id" }),
    true
  );

  // Isolated ADMIN never inherits clinical schedule or clinical publishing
  assert.equal(canAccess(isolatedAdmin, PERMISSIONS.SETTINGS_MANAGE), true);
  assert.equal(canAccess(isolatedAdmin, PERMISSIONS.CONTENT_WRITE), true);
  assert.equal(canAccess(isolatedAdmin, PERMISSIONS.CONTENT_PUBLISH), false);
  assert.equal(canAccess(isolatedAdmin, PERMISSIONS.APPOINTMENT_WRITE), false);
  assert.equal(canAccess(isolatedAdmin, PERMISSIONS.APPOINTMENT_READ, { clinicOperation: true }), false);
});

test("secretary is strictly restricted to operational schedule and own account", () => {
  const secretary = { userId: "sec-1", roles: [ROLES.SECRETARY] };

  assert.equal(canAccess(secretary, PERMISSIONS.PROFESSIONAL_PANEL), true);
  assert.equal(canAccess(secretary, PERMISSIONS.ACCOUNT_SELF, { targetUserId: "sec-1" }), true);
  assert.equal(canAccess(secretary, PERMISSIONS.ACCOUNT_SELF, { targetUserId: "other" }), false);
  assert.equal(canAccess(secretary, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true }), true);
  assert.equal(canAccess(secretary, PERMISSIONS.APPOINTMENT_READ, { clinicOperation: true }), true);

  // Denials
  assert.equal(canAccess(secretary, PERMISSIONS.CONTENT_WRITE), false);
  assert.equal(canAccess(secretary, PERMISSIONS.CONTENT_PUBLISH), false);
  assert.equal(canAccess(secretary, PERMISSIONS.SETTINGS_MANAGE), false);
  assert.equal(canAccess(secretary, PERMISSIONS.PATIENT_PORTAL), false);
});

test("patient accesses exclusively own portal and own resources, never professional panel or third-party records", () => {
  const patient = { userId: "pat-1", roles: [ROLES.PATIENT] };

  assert.equal(canAccess(patient, PERMISSIONS.PANEL_ACCESS), true);
  assert.equal(canAccess(patient, PERMISSIONS.PATIENT_PORTAL, { patientUserId: "pat-1" }), true);
  assert.equal(canAccess(patient, PERMISSIONS.APPOINTMENT_READ, { patientUserId: "pat-1" }), true);
  assert.equal(canAccess(patient, PERMISSIONS.APPOINTMENT_REQUEST, { patientUserId: "pat-1" }), true);
  assert.equal(canAccess(patient, PERMISSIONS.ACCOUNT_SELF, { targetUserId: "pat-1" }), true);

  // Strict cross-patient and cross-area denials
  assert.equal(canAccess(patient, PERMISSIONS.PROFESSIONAL_PANEL), false);
  assert.equal(canAccess(patient, PERMISSIONS.PATIENT_PORTAL, { patientUserId: "pat-2" }), false);
  assert.equal(canAccess(patient, PERMISSIONS.APPOINTMENT_READ, { patientUserId: "pat-2" }), false);
  assert.equal(canAccess(patient, PERMISSIONS.APPOINTMENT_READ, {}), false);
  assert.equal(canAccess(patient, PERMISSIONS.APPOINTMENT_REQUEST, { patientUserId: "pat-2" }), false);
  assert.equal(canAccess(patient, PERMISSIONS.APPOINTMENT_WRITE), false);
  assert.equal(canAccess(patient, PERMISSIONS.CONTENT_WRITE), false);
  assert.equal(canAccess(patient, PERMISSIONS.SETTINGS_MANAGE), false);
});

test("escopo clínico é exclusivo de DOCTOR e documentos privados pertencem só ao próprio paciente", () => {
  const titular = { userId: "douglas-id", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const isolatedAdmin = { userId: "admin-only", roles: [ROLES.ADMIN] };
  const secretary = { userId: "sec-1", roles: [ROLES.SECRETARY] };
  const patient = { userId: "patient-1", roles: [ROLES.PATIENT] };
  const otherPatient = { userId: "patient-2", roles: [ROLES.PATIENT] };

  // clinical.* exige DOCTOR: ADMIN isolado, SECRETARY e PATIENT são negados.
  assert.equal(canAccess(titular, PERMISSIONS.CLINICAL_READ), true);
  assert.equal(canAccess(titular, PERMISSIONS.CLINICAL_WRITE), true);
  for (const actor of [isolatedAdmin, secretary, patient, null]) {
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_READ), false);
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_WRITE), false);
  }

  // patient.document: somente o próprio paciente, nunca equipe ou terceiros.
  assert.equal(
    canAccess(patient, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "patient-1" }),
    true
  );
  assert.equal(
    canAccess(patient, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "patient-2" }),
    false
  );
  assert.equal(canAccess(patient, PERMISSIONS.PATIENT_DOCUMENT, {}), false);
  assert.equal(
    canAccess(otherPatient, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "patient-1" }),
    false
  );
  assert.equal(
    canAccess(secretary, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "sec-1" }),
    false
  );
  assert.equal(
    canAccess(isolatedAdmin, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "admin-only" }),
    false
  );
  assert.equal(
    canAccess(titular, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "douglas-id" }),
    false
  );
});

