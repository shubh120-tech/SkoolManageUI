# Plan: Fee Heads on Admission & Annual / One-Time Fees

## Goal

1. **Assign on admission**: When a student is admitted, automatically assign certain fee heads (e.g. Admission Fee, one-time Annual Fee) from that class’s fee structure.
2. **Annual / one-time fees**: Support fee heads that are charged once (at admission or once per year) rather than every month. These use the existing **One-time** (non‑recurring) fee head type; we only need to assign them once (e.g. at admission).

---

## Current Behaviour

- **Fee heads**: Can be **Recurring** (monthly) or **One-time** (existing `isRecurring`).
- **Class fee structure**: Per class, fee heads have **amount**, **optional** (mandatory vs optional). No “assign on admission” flag yet.
- **Assign fees**: Done manually from “Assign fees to students” (by class/section and month). **assign-from-class** creates only **mandatory** fees for a given due date (one month).
- **Student admission**: `POST /students` creates the student; no automatic fee assignment.

---

## Plan

### 1. Class fee structure: “Assign on admission” flag

- **Per fee head in a class**, add a boolean: **Assign on admission**.
- **Meaning**: When a student is admitted to this class, create one fee assignment for this fee head (amount from structure, due date = 1st of admission month). Use same `student_fee_assignments` table; no new tables.
- **Backend (required for persistence)**  
  - Add column `assign_on_admission` (boolean) to `class_fee_structures` (or equivalent).  
  - **GET** `/fees/class-structures/{classId}`: include `assignOnAdmission` per row.  
  - **POST** `/fees/class-structures`: accept `assignOnAdmission` per fee head (e.g. same length as `feeHeadIds`).
- **Frontend**  
  - **Class Fee Structure** page: add “Assign on admission” column with a checkbox per fee head.  
  - Save payload: send `assignOnAdmission: boolean[]` (or one value per fee head in order).  
  - When loading structure, read `assignOnAdmission` and show checkboxes.

### 2. Student admission: auto-assign fees

- **When** a student is successfully created (admission):
  1. **Mandatory monthly fees for current month**  
     Call existing `POST /fees/students/assign-from-class` with `studentId`, `classId`, `dueDate` = 1st of current month. So the first month’s mandatory fees are created.
  2. **“Assign on admission” fee heads**  
     - GET class fee structure for the student’s `classId`.  
     - For each fee head in the structure where `assignOnAdmission === true`, call existing `POST /fees/students/add-fee` with `studentId`, `feeHeadId`, `amount` (from structure), `dueDate` = 1st of current month (or admission date).  
     - This covers one-time / annual fees (e.g. Admission Fee, Annual Lab Fee) that are charged once at admission.

- **Frontend**  
  - **Students page**: after `admitStudent` succeeds (response contains or we already have `studentId`, `classId` from form):  
    1. Call `feesApi.assignFeeToStudent({ studentId, classId, dueDate })` for current month.  
    2. Call `feesApi.getClassFeeStructure(classId)` and for each row with `assignOnAdmission` call `feesApi.addStudentFee({ studentId, feeHeadId, amount, dueDate })`.  
  - Handle errors (e.g. toast) and invalidate relevant queries. Optional: disable “Admit” or show loading while these run (or run in background and show “Fees will be assigned” message).

### 3. Annual / one-time fees (no schema change)

- **Existing**: Fee head type **One-time** (`isRecurring: false`) already exists.  
- **Usage**:  
  - Add one-time fee heads (e.g. “Admission Fee”, “Annual Fee”) in Fee Heads.  
  - In Class Fee Structure, set **amount** and optionally **Assign on admission**.  
  - When student is admitted, step 2 above creates **one** assignment per such fee head (single due date).  
- No “annual” vs “monthly” in the DB; “annual” is just a one-time fee that we assign once (e.g. at admission or manually for a chosen month).

### 4. Optional: Backend-driven admission fees

- **Alternative**: Backend on `POST /students` (or a separate service) creates the student and then:  
  - Calls assign-from-class for current month.  
  - Reads class fee structure and creates assignments for `assign_on_admission` fee heads.  
- **Pros**: Single transaction, consistent even if frontend skips a step. **Cons**: Requires backend change. Frontend-driven approach works with current APIs.

---

## Summary

| Item | Action |
|------|--------|
| Class fee structure | Add “Assign on admission” checkbox per fee head; persist via backend `assign_on_admission`; send in POST, read in GET. |
| Student admission (frontend) | After admit success: (1) assign-from-class for current month, (2) get class structure, (3) add-fee for each assign-on-admission row. |
| Annual / one-time | Use existing One-time fee heads; assign once at admission (or manually) via assign-on-admission or Add fee. |
| Backend | Add `assign_on_admission` to class fee structure storage and API request/response. |

---

## Files to change (implementation)

1. **ClassFeeStructurePage.js** – Add “Assign on admission” column and state; include in save payload; read from structure.
2. **StudentsPage.js** – After createMutation success: call assign-from-class, then get class structure and call addStudentFee for each assign-on-admission fee head.
3. **api.js** – If backend expects new field: ensure createClassFeeStructure sends `assignOnAdmission`; no change to getClassFeeStructure (response handling only in components).
4. **FEE_MANAGEMENT_ARCHITECTURE.md** – Short note on assign-on-admission and admission-time flow.
