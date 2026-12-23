-- Anti double-booking: um profissional nao pode ter dois atendimentos individuais ativos sobrepostos.
-- Intervalos [) => 10:00-11:00 e 11:00-12:00 sao permitidos. Turmas (exclusive=false) e modo dia (all_day) ficam de fora (API + advisory lock).
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_no_overlap" EXCLUDE USING gist (
  "professional_id" WITH =,
  tstzrange("starts_at", "ends_at", '[)') WITH &&
) WHERE ("status" = 'active' AND "exclusive" AND NOT "all_day");
