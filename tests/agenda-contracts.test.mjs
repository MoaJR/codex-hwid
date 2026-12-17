import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();

test("NewAppointmentDialog, NewPatientDialog, and RescheduleAppointmentDialog reset transient state on open/switch", async () => {
  const dialogsSrc = await fs.readFile(
    path.join(ROOT, "src/components/scheduling/staff-agenda-dialogs.tsx"),
    "utf8"
  );

  // NewAppointmentDialog must clear serviceCode/slotIso when reopened without initial values
  // and must not keep patientId in its sync useEffect dependency array (which caused snap-back).
  assert.match(
    dialogsSrc,
    /setServiceCode\(\s*initialServiceCode && services\.some\(/,
    "NewAppointmentDialog should reset serviceCode when initialServiceCode is absent"
  );
  assert.match(
    dialogsSrc,
    /setSlotIso\(initialSlotIso \|\| ""\)/,
    "NewAppointmentDialog should reset slotIso to initialSlotIso or empty string"
  );
  assert.doesNotMatch(
    dialogsSrc,
    /initialSlotIso,\s*patients,\s*services,\s*patientId,\s*\]/,
    "NewAppointmentDialog useEffect must not depend on patientId"
  );

  // NewPatientDialog must reset errorMsg, submitting, and credentials when opening/closing
  assert.match(
    dialogsSrc,
    /setErrorMsg\(null\);\s*setSubmitting\(false\);\s*\} else \{\s*setName\(""\);\s*setEmail\(""\);\s*setPassword\(""\);/,
    "NewPatientDialog should clear fields and error state across open/close cycles"
  );

  // RescheduleAppointmentDialog must reset selectedSlot when appointment changes
  assert.match(
    dialogsSrc,
    /useEffect\(\(\) => \{\s*setSelectedSlot\(""\);\s*\}, \[appointment\?\.id\]\);/,
    "RescheduleAppointmentDialog should reset selectedSlot on appointment switch"
  );
});

test("StaffAgendaWorkspace avoids stale quick-block closure and resets grid-slot state on patient schedule actions", async () => {
  const workspaceSrc = await fs.readFile(
    path.join(ROOT, "src/components/scheduling/staff-agenda-workspace.tsx"),
    "utf8"
  );

  // State declarations matching empty string resets (type-safe for string and string | null)
  for (const stateName of [
    "newApptServiceCode",
    "newApptSlotIso",
    "clickedSlotLabel",
    "clickedSlotStartsAt",
  ]) {
    assert.ok(
      workspaceSrc.includes(stateName),
      `Expected state variable ${stateName} in staff-agenda-workspace.tsx`
    );
  }

  // Ensure clickedSlotLabel and clickedSlotStartsAt are string or string | null (not Date)
  assert.doesNotMatch(
    workspaceSrc,
    /useState<Date(?:\s*\|\s*null)?>.*clickedSlot/,
    "clickedSlot states must remain string or string | null"
  );
  assert.doesNotMatch(
    workspaceSrc,
    /clickedSlot(?:Label|StartsAt)\s*[!=]==?\s*null/,
    "clickedSlot consumers should use truthiness so empty string resets work cleanly"
  );

  assert.match(
    workspaceSrc,
    /async function handleQuickBlockSlot\(startsAtIso: string\)/,
    "handleQuickBlockSlot should not trap stale handlers in useCallback(..., [])"
  );

  const resetOccurrences = workspaceSrc.match(
    /setNewApptServiceCode\(""\);\s*setNewApptSlotIso\(""\);\s*setClickedSlotLabel\(""\);\s*setClickedSlotStartsAt\(""\);/g
  );
  assert.ok(
    resetOccurrences && resetOccurrences.length >= 3,
    "Patient card, table, and drawer + Agendar actions must reset stale clicked-slot state"
  );
});

test("AgendaCalendarView skips no-op exception PATCH updates and labels exception action buttons accessibly", async () => {
  const calendarSrc = await fs.readFile(
    path.join(ROOT, "src/components/scheduling/agenda-calendar-view.tsx"),
    "utf8"
  );

  assert.match(
    calendarSrc,
    /className="agenda-band-block-remove"\s+aria-label=\{/,
    "Exception band action button must define a descriptive aria-label"
  );
  assert.ok(
    calendarSrc.includes("Liberar bloqueio de horário") &&
      calendarSrc.includes("Remover turno extra de horário"),
    "Exception band action aria-labels should distinguish blocks and extra openings"
  );

  // Verify rawEx is declared in scope above onEndResize and handled null-safely
  assert.match(
    calendarSrc,
    /const rawEx =\s*b\.kind === "BLOCK"/,
    "Expected nullable rawEx binding for background band resize callbacks"
  );
  assert.match(
    calendarSrc,
    /Boolean\(\s*rawEx &&/,
    "onEndResize must check rawEx for null before comparing timestamps"
  );
  const unchangedGuards = calendarSrc.match(/if \(!unchanged\) \{\s*onUpdateException/g);
  assert.equal(
    unchangedGuards?.length,
    2,
    "Both executeLaneDrop and onEndResize must guard against no-op exception PATCH updates"
  );

  // Verify resizingActiveRef and final touch distance guard in onPointerUp
  assert.match(calendarSrc, /resizingActiveRef\.current/);
  assert.match(calendarSrc, /movedTooFarForTap \|\|\s*Math\.abs\(e\.clientY - pointerSelection\.startClientY\)/);

  // Verify NewAppointmentDialog prevSyncKeyRef and StaffAgendaWorkspace remoteFetchSeqRef
  const dialogsSrc = await fs.readFile(
    path.join(ROOT, "src/components/scheduling/staff-agenda-dialogs.tsx"),
    "utf8"
  );
  const workspaceSrc = await fs.readFile(
    path.join(ROOT, "src/components/scheduling/staff-agenda-workspace.tsx"),
    "utf8"
  );
  assert.match(dialogsSrc, /prevSyncKeyRef\.current/);
  assert.match(workspaceSrc, /remoteFetchSeqRef\.current/);
});
