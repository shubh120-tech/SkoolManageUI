# Fee Management Architecture

This document describes how fees are managed end-to-end: from fee heads and class structures to student assignments, discounts, and payments.

**Fees are monthly or one-time.** Amounts in the class fee structure are **per month (₹/month)** for recurring fees. Fee heads can be **One-time** (e.g. Admission Fee, Annual Fee); these are assigned once (e.g. at admission). **Assign on admission**: fee heads marked "Assign on admission" in the class structure are auto-assigned when a student is admitted to that class (see §5.1).

---

## 1. High-Level Flow

```
Fee Heads (master)  →  Class Fee Structure  →  Student Fee Assignments  →  Fee Payments
     (Tuition,           (per class: ₹/month       (per student, per         (receipts;
  Transport, etc.)        + mandatory/optional)    month; due 1st)            marks paid)
```

1. **Fee Heads**: School defines reusable fee types (e.g. Tuition, Library, Transport). Each can be recurring or one-time.
2. **Class Fee Structure**: For each **class**, the school attaches fee heads with **amounts per month (₹/month)** and marks each as **mandatory** or **optional**.
3. **Student Fee Assignments**: For a student, fees are either:
   - **Assigned from class**: All **mandatory** fees from the student’s class are created in one go (with a due date). **Optional** fees (e.g. Transport) are **not** assigned here.
   - **Assign on admission**: Fee heads marked **Assign on admission** in the class structure are auto-assigned when a student is admitted (one assignment per such fee head, due date = 1st of admission month). Use for Admission Fee, Annual Fee, etc.
   - **Add optional fee**: Per student, staff can add an optional fee (e.g. Transport) from the class structure; discount can be set per assignment.
4. **Discount**: Per assignment, staff can set **discount amount** and **reason** (scholarship, sibling discount, etc.). Net = amount − discount (+ late fine if any).
5. **Payments**: Staff records payments (receipt number, amount, date). Backend prevents overpayment and duplicate receipt numbers; it can mark assignments as paid when total paid ≥ total due.

---

## 2. Database Layer (PostgreSQL)

All fee data is **school-scoped** (`school_id`). Tables live in `SchoolManagement/src/db/schema.sql`; procedures in `stored_procedures_fees.sql`.

### 2.1 Tables

| Table | Purpose |
|-------|--------|
| **fee_heads** | Master list of fee types per school. `name`, `is_recurring`. Unique `(school_id, name)`. |
| **class_fee_structures** | Per-class mapping: which fee heads, amount, and whether optional. `class_id`, `fee_head_id`, `amount`, `is_optional`. |
| **student_fee_assignments** | Per-student fee line items. `student_id`, `fee_head_id`, `amount`, `due_date`, `discount_amount`, `discount_reason`, `late_fine_amount`, `is_paid`. |
| **fee_payments** | Payment records. `student_id`, `receipt_number`, `amount_paid`, `payment_date`. Unique `(school_id, receipt_number)`. |

Soft delete is used: `is_deleted` (and often `updated_at` / `updated_by`) on fee_heads, class_fee_structures, student_fee_assignments, fee_payments.

### 2.2 Stored Procedures & Functions

| Routine | Purpose |
|--------|--------|
| **fn_fee_head_create** | Create fee head; returns JSON (Id, Name, IsRecurring). |
| **sp_fee_head_update** | Update fee head name / is_recurring. |
| **sp_fee_head_soft_delete** | Soft delete fee head. |
| **fn_fee_heads_get_all** | List fee heads (optional include deleted). |
| **sp_class_fee_structure_set** | Replace class fee structure: arrays of fee_head_ids, amounts, is_optional. |
| **fn_class_fee_structures_get** | Get class fee structure as JSON (Id, ClassId, FeeHeadId, Amount, IsOptional). |
| **sp_student_fee_assign_from_class** | Create **mandatory-only** student_fee_assignments from class structure for one student (given class_id, due_date). |
| **sp_student_fee_add_optional** | Add one **optional** fee for a student from class structure (checks class_fee_structures for that fee_head + class, is_optional = true). |
| **sp_student_fee_assignment_set_discount** | Update discount_amount and discount_reason for one assignment; validates discount ≤ amount. |
| **fn_student_fee_assignments_get** | Get all assignments for a student as JSON (Id, FeeHeadId, Amount, DueDate, DiscountAmount, DiscountReason, LateFineAmount, IsPaid). |
| **fn_student_fee_summary_get** | Get fee summary for a student: TotalDue, TotalPaid, Pending (JSON). |
| **sp_fee_record_payment** | Insert fee_payment; validations: no duplicate receipt_number, no overpayment (total paid ≤ total due); can mark assignments as paid. |

---

## 3. Backend (ASP.NET Core)

- **Controller**: `SchoolManagement.API/Controllers/FeesController.cs` — route prefix `"/fees"`, permission checks `Fees.Manage` / `Fees.View`.
- **Service**: `SchoolManagement.Infrastructure/Services/FeeService.cs` — implements `IFeeService`; uses Dapper + `IDbConnectionFactory` and calls the PostgreSQL procedures/functions above.
- **DTOs**: `SchoolManagement.Application/Fees/Dtos/FeeDtos.cs` — request/response models for all fee operations.

### 3.1 API Endpoints

| Method | Route | Permission | Purpose |
|--------|--------|------------|--------|
| POST | `/fees/heads` | Fees.Manage | Create fee head |
| PUT | `/fees/heads/{feeHeadId}` | Fees.Manage | Update fee head |
| GET | `/fees/heads` | Fees.View | List fee heads (query: showInactive) |
| DELETE | `/fees/heads/{feeHeadId}` | Fees.Manage | Soft delete fee head |
| POST | `/fees/class-structures` | Fees.Manage | Set class fee structure (ClassId, FeeHeadIds[], Amounts[], IsOptional[]) |
| GET | `/fees/class-structures/{classId}` | Fees.View | Get class fee structure |
| POST | `/fees/students/assign-from-class` | Fees.Manage | Assign mandatory fees from class to one student (StudentId, ClassId, DueDate) |
| GET | `/fees/students/{studentId}/assignments` | Fees.View | Get student’s fee assignments |
| GET | `/fees/students/{studentId}/summary` | Fees.View | Get fee summary: TotalDue, TotalPaid, Pending |
| GET | `/fees/class-section/pending?classId=&sectionId=&academicSessionId=` | Fees.View, Manage, Payments (+ `.All` variants) | List students in class/section/session with **pending fee &gt; 0**. Teachers/staff without school-wide fee `.All` permissions only for **assigned** class+section (same rule as other fee reads). |
| POST | `/fees/students/add-optional-fee` | Fees.Manage | Add optional fee for student (StudentId, ClassId, FeeHeadId, DueDate) |
| PUT | `/fees/students/assignments/{assignmentId}/discount` | Fees.Manage | Set discount on assignment (DiscountAmount, DiscountReason) |
| POST | `/fees/payments` | Fees.Manage | Record payment (StudentId, ReceiptNumber, AmountPaid, PaymentDate) |
| GET | `/fees/payments` | Fees.View | List payments with pagination (query: page, pageSize, search, dateFrom, dateTo). **Must filter by school_id** (tenant). Response: `{ data: Payment[], totalCount: number, totalCollected?: number }` or equivalent so the UI can show the table and stats. |

Tenant context: all operations use `_tenantContext.SchoolId` so data is isolated per school. The payments list is optimized for many schools by using server-side pagination and search; the backend must scope all queries by `school_id`.

---

## 4. Frontend (React)

- **API client**: `src/lib/api.js` — `feesApi` with methods matching the endpoints above.
- **Routes** (under `/fees`):
  - `/fees` — Fee Heads (FeesPage).
  - `/fees/structure` — Class Fee Structure (ClassFeeStructurePage).
  - `/fees/assign` — Assign fees to students (AssignFeesToStudentsPage).
  - `/fees/students/manage` — Manage student fees: optional fees + discounts (ManageStudentFeesPage).
  - `/fees/payments` — Record payments (FeePaymentsPage).
  - `/fees/pending-by-class` — Pending fees by class/section (FeePendingByClassPage); admin sees all classes; teachers with scoped permissions see assigned classes only (UI + API).

### 4.1 Pages and Responsibilities

| Page | What it does |
|------|----------------|
| **FeesPage** | CRUD fee heads: create, edit, delete, list. Links to Class Fee Structure. |
| **ClassFeeStructurePage** | Select class; list fee heads with amount and **Optional** checkbox; save replaces that class’s structure (POST class-structures). |
| **AssignFeesToStudentsPage** | Select class + section → list students (by class/section). Set due date; “Assign to all” calls assign-from-class for each student (mandatory fees only). Link to Manage student fees. |
| **ManageStudentFeesPage** | Active session only. Select class → section → student. Shows **fee summary** (Total due, Total paid, Pending); assignments table; “Add optional fee”, “Discount” per row. |
| **FeePaymentsPage** | Record payment: student, receipt number, amount, date (POST payments). |

---

## 5. Data Flow Summary

1. **Define fee types**: FeesPage → POST `/fees/heads` → `fn_fee_head_create` → `fee_heads`.
2. **Define structure per class**: ClassFeeStructurePage → POST `/fees/class-structures` → `sp_class_fee_structure_set` → `class_fee_structures`.
3. **Assign mandatory fees to students**: AssignFeesToStudentsPage → for each student POST `/fees/students/assign-from-class` → `sp_student_fee_assign_from_class` → `student_fee_assignments` (only mandatory from class).
4. **Add optional fees / set discounts**: ManageStudentFeesPage → POST add-optional-fee and PUT assignment discount → `sp_student_fee_add_optional`, `sp_student_fee_assignment_set_discount` → `student_fee_assignments`.
5. **Record payment**: FeePaymentsPage → POST `/fees/payments` → `sp_fee_record_payment` → `fee_payments`; backend may set `student_fee_assignments.is_paid` when dues are covered.

### 5.1 Assign fees on admission

When a **student is admitted** (Students page → Add student), the frontend:

1. Calls **assign-from-class** for the new student with due date = 1st of current month (assigns mandatory monthly fees for this month).
2. Fetches **class fee structure** for the student’s class; for each fee head with **assign on admission** = true, calls **add-fee** with the same due date (assigns Admission Fee, Annual Fee, etc. once).

So newly admitted students get current-month mandatory fees plus any one-time/admission fee heads configured for that class. Backend must support `assign_on_admission` in class fee structure (GET/POST) for this to persist.

---

## 6. Important Business Rules

- **Mandatory vs optional**: Class structure marks each head as mandatory or optional. “Assign from class” creates only mandatory assignments. Optional fees are added per student (e.g. Transport).
- **Discount**: Stored per assignment; net = amount − discount (+ late fine if any). Backend enforces discount ≤ amount and non-negative.
- **Payments**: Receipt number unique per school; overpayment rejected (total paid ≤ total due). Assignments can be marked paid when total payments cover total due.
- **Multi-tenancy**: Every table and procedure is scoped by `school_id` from tenant context.

---

## 7. How to check how much is due or pending for a student

- **Total due**: Sum of (amount − discount + late fine) for all that student’s fee assignments.
- **Total paid**: Sum of all fee payments recorded for that student.
- **Pending**: Total due − Total paid (shown as 0 if overpaid).

**In the UI**: Go to **Manage student fees** (`/fees/students/manage`) → select Class, Section, then the **Student**. A **Fee summary** card shows **Total due**, **Total paid**, and **Pending** (in ₹). The summary updates when you add optional fees, set discounts, or when payments are recorded (refresh or re-select the student after recording payment on Fee payments page).

**Via API**: `GET /fees/students/{studentId}/summary` returns `{ totalDue, totalPaid, pending }` (or PascalCase depending on serializer). Backend uses DB function `fn_student_fee_summary_get(school_id, student_id)`.

---

## 8. Managing fees on a monthly basis

Fees are **monthly** when each month has its own **due date** (e.g. 1st of the month). Each `student_fee_assignment` has one `due_date`, so “monthly” means one set of assignments per month (e.g. April 1, May 1, June 1…).

### 8.1 Recommended workflow

1. **One-time setup**
   - Create **Fee heads** (e.g. Tuition, Transport) and set **Class fee structure** with **amounts per month (₹/month)** and mandatory/optional per class.

2. **Each month (or in bulk)**
   - Go to **Assign fees to students** (`/fees/assign`).
   - Select **Class** and **Section**.
   - Choose either:
     - **One month**: pick **Month** (e.g. Apr 2025) → “Assign fee structure to all” creates mandatory fees for that month only.
     - **Range of months**: set **From month** and **To month** (e.g. Apr 2025 – Dec 2025) → “Assign for selected months” creates mandatory fees for the 1st of each month in range.
   - For **optional** fees (e.g. Transport), use **Manage student fees** and add them per student with due date = 1st of the month.

3. **Discounts**
   - Set per assignment on **Manage student fees** (applies to that due date / month only).

4. **Payments**
   - Record payments on **Fee payments**. Payments are against the student’s total dues; backend applies them and can mark assignments as paid when dues are covered. You can still think of “monthly dues” because each assignment has a `due_date` (the month it belongs to).

### 8.2 Conventions that help monthly management

- Use **due date = 1st of the month** (e.g. 2025-04-01, 2025-05-01) for recurring fees so “month” is clear.
- **Assign for range of months** on the Assign page creates one assignment set per month in the range (no new backend API; same assign-from-class called once per student per month).
- When adding **optional** fees for a month, pick the same 1st-of-month date in **Manage student fees** so reports and expectations stay “per month”.

### 8.3 Summary

| Goal | Where | How |
|------|--------|-----|
| Assign one month | Assign fees to students | Pick **Month** → “Assign for this month” (due 1st) |
| Assign many months at once | Assign fees to students | “Assign for range of months” (From month – To month) → one set per month |
| Add optional fee for a month | Manage student fees | Add optional fee with due date = 1st of that month |
| Set discount for a month | Manage student fees | Discount on the assignment for that due date |
| Collect payment | Fee payments | Record payment; backend matches to dues and marks paid |

This is the full architecture for how fees are managed from definition to payment in your school management system.
