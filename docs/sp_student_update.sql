-- =============================================================================
-- Run this in the SAME PostgreSQL database your SchoolManagement API uses.
-- This version updates both class_id and section_id (13 parameters).
--
-- BACKEND (C#) MUST call this procedure with exactly 13 parameters in this order:
--   student_id (uuid), school_id (uuid), first_name (text), middle_name (text),
--   last_name (text), date_of_birth (timestamptz), email (text),
--   parent_mobile_no (text), address_line (text), blood_group (text), aadhar_no (text),
--   class_id (uuid), section_id (uuid)
--
-- How to run: Connect to your app database in pgAdmin/DBeaver/psql, then execute this file.
-- =============================================================================

CREATE OR REPLACE PROCEDURE public.sp_student_update(
  p_student_id uuid,
  p_school_id uuid,
  p_first_name text,
  p_middle_name text,
  p_last_name text,
  p_date_of_birth timestamp with time zone,
  p_email text,
  p_parent_mobile_no text,
  p_address_line text,
  p_blood_group text,
  p_aadhar_no text,
  p_class_id uuid,
  p_section_id uuid
)
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE students
  SET
    first_name       = COALESCE(NULLIF(TRIM(p_first_name), ''), first_name),
    middle_name      = COALESCE(NULLIF(TRIM(p_middle_name), ''), middle_name),
    last_name        = COALESCE(NULLIF(TRIM(p_last_name), ''), last_name),
    date_of_birth    = COALESCE(p_date_of_birth, date_of_birth),
    email            = COALESCE(NULLIF(TRIM(p_email), ''), email),
    parent_mobile_no = COALESCE(NULLIF(TRIM(p_parent_mobile_no), ''), parent_mobile_no),
    address_line     = COALESCE(NULLIF(TRIM(p_address_line), ''), address_line),
    blood_group      = COALESCE(NULLIF(TRIM(p_blood_group), ''), blood_group),
    aadhar_no        = COALESCE(NULLIF(TRIM(p_aadhar_no), ''), aadhar_no),
    class_id         = COALESCE(p_class_id, class_id),
    section_id       = COALESCE(p_section_id, section_id),
    updated_at       = NOW()
  WHERE id = p_student_id
    AND school_id = p_school_id;
END;
$$;
