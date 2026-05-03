# Backend: Student Update (classId + sectionId)

The frontend sends this payload when updating a student:

```json
{
  "firstName": "...",
  "middleName": "...",
  "lastName": "...",
  "dateOfBirth": "2017-10-20",
  "email": "...",
  "classId": "0d09c056-3cef-4bfd-af31-ef0135a91c55",
  "sectionId": "51b4cce9-1e50-4b17-8a35-06b88c1628bd",
  "parentMobileNo": "...",
  "addressLine": "...",
  "bloodGroup": "...",
  "aadharNo": "..."
}
```

## 1. Database

Run **`sp_student_update.sql`** in your PostgreSQL app database. The procedure expects **13 parameters** in this order:

| #  | Parameter       | Type      | Source in request |
|----|-----------------|-----------|-------------------|
| 1  | student_id      | uuid      | Route/URL (id)    |
| 2  | school_id       | uuid      | Tenant context     |
| 3  | first_name      | text      | firstName         |
| 4  | middle_name     | text      | middleName        |
| 5  | last_name       | text      | lastName          |
| 6  | date_of_birth   | timestamptz | dateOfBirth     |
| 7  | email           | text      | email             |
| 8  | parent_mobile_no| text      | parentMobileNo    |
| 9  | address_line    | text      | addressLine       |
| 10 | blood_group     | text      | bloodGroup        |
| 11 | aadhar_no       | text      | aadharNo          |
| 12 | class_id        | uuid      | classId           |
| 13 | section_id      | uuid      | sectionId         |

## 2. C# (StudentService / Dapper)

**UpdateStudentRequestDto** already has **ClassId** and **SectionId**. The issue is the **CALL** string: it must pass **13** parameters including `@p_class_id` and `@p_section_id`, and must **not** pass `@p_user_id` (the current `sp_student_update` in the doc has no `p_user_id` parameter).

### Fix in `UpdateStudentAsync`

1. **Remove** `p_user_id` from the call (the procedure doesn’t use it):
   - Delete the line: `p.Add("p_user_id", _currentUser.UserId ?? Guid.Empty);`

2. **Change the CALL** so it passes `p_class_id` and `p_section_id` instead of `p_user_id`:

**Current (wrong):**
```csharp
await conn.ExecuteAsync("CALL sp_student_update(@p_school_id,@p_student_id,@p_first_name,@p_middle_name,@p_last_name,@p_date_of_birth,@p_email,@p_parent_mobile_no,@p_address_line,@p_blood_group,@p_aadhar_no,@p_user_id)", p);
```

**Correct:**
```csharp
await conn.ExecuteAsync(
    "CALL sp_student_update(@p_school_id,@p_student_id,@p_first_name,@p_middle_name,@p_last_name,@p_date_of_birth,@p_email,@p_parent_mobile_no,@p_address_line,@p_blood_group,@p_aadhar_no,@p_class_id,@p_section_id)",
    p);
```

You already have:
- `p.Add("p_class_id", request.ClassId);`
- `p.Add("p_section_id", request.SectionId);`

So after removing `p_user_id` from both the `DynamicParameters` and the CALL string and adding `@p_class_id` and `@p_section_id` to the CALL, the procedure will receive all 13 parameters and class/section will be updated.

## 3. If you still use the old 12-parameter procedure

If your C# is still calling with **12** parameters (no section_id), you have two options:

- **Option A:** Change C# to pass 13 parameters (add `SectionId`) and use the 13-param procedure from `sp_student_update.sql` (recommended).
- **Option B:** Keep a 12-param procedure (only class_id, no section_id) and do not pass section_id from C#. Then section will not be updated.

Using the 13-parameter procedure and passing both `ClassId` and `SectionId` from the backend fixes “backend and database not handling the request” for class and section.
