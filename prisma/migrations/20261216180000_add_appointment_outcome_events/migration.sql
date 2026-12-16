-- Add COMPLETED and NO_SHOW values to AppointmentEventKind for outcome audit events
ALTER TYPE "AppointmentEventKind" ADD VALUE IF NOT EXISTS 'COMPLETED';
ALTER TYPE "AppointmentEventKind" ADD VALUE IF NOT EXISTS 'NO_SHOW';
