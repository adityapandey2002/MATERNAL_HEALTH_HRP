-- 012_registration_vitals.sql
-- Registration vitals that match the selected HRP complication.
--
-- Anaemia already records haemoglobin. A PIH registration needs the blood
-- pressure that defines it and a GDM registration needs the blood sugar, so the
-- block and district panels can see what triggered the referral. All three are
-- nullable: a complication that is not selected has nothing to record, and
-- historical rows must keep parsing.

alter table patients add column if not exists registration_bp_systolic smallint;
alter table patients add column if not exists registration_bp_diastolic smallint;
alter table patients add column if not exists registration_blood_sugar smallint;

alter table patients drop constraint if exists patients_registration_bp_check;
alter table patients add constraint patients_registration_bp_check
  check (
    (registration_bp_systolic is null or registration_bp_systolic between 60 and 260)
    and (registration_bp_diastolic is null or registration_bp_diastolic between 30 and 160)
    and (
      registration_bp_systolic is null
      or registration_bp_diastolic is null
      or registration_bp_systolic > registration_bp_diastolic
    )
  );

alter table patients drop constraint if exists patients_registration_blood_sugar_check;
alter table patients add constraint patients_registration_blood_sugar_check
  check (registration_blood_sugar is null or registration_blood_sugar between 20 and 600);
