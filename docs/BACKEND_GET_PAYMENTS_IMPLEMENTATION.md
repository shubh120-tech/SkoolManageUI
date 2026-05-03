# Backend: Implement GET /fees/payments (list with pagination)

Use this in your **SchoolManagement** backend so the Fee Payments page can load payment history. All queries must filter by **school_id** (tenant).

---

## 1. Database (PostgreSQL)

Use two queries from C# (no stored procedure required): one for **total count and total collected**, one for the **page of rows** with student name and admission_no. Both must filter by **school_id** and the same search.

**Assumptions:** Table `fee_payments` has `school_id`, `student_id`, `receipt_number`, `amount_paid`, `payment_date`, and optionally `payment_method`, `is_deleted`. Table `students` has `id`, `school_id`, `first_name`, `last_name` (or `full_name`), `admission_no`.

**Totals query (same WHERE as list, no LIMIT/OFFSET):**

```sql
SELECT COUNT(*)::bigint AS total_count, COALESCE(SUM(fp.amount_paid), 0) AS total_collected
FROM fee_payments fp
LEFT JOIN students s ON s.id = fp.student_id AND s.school_id = fp.school_id
WHERE fp.school_id = @SchoolId
  AND (fp.is_deleted = false OR fp.is_deleted IS NULL)
  AND (@Search = '' OR fp.receipt_number ILIKE '%' || @Search || '%'
       OR (COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,'')) ILIKE '%' || @Search || '%'
       OR s.admission_no ILIKE '%' || @Search || '%');
```

**List query (paginated):**

```sql
SELECT fp.id, fp.receipt_number AS ReceiptNumber, fp.student_id AS StudentId,
       TRIM(COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,'')) AS StudentName,
       COALESCE(s.admission_no,'') AS AdmissionNo, fp.amount_paid AS AmountPaid,
       COALESCE(fp.payment_method,'cash') AS PaymentMethod, fp.payment_date AS PaymentDate
FROM fee_payments fp
LEFT JOIN students s ON s.id = fp.student_id AND s.school_id = fp.school_id
WHERE fp.school_id = @SchoolId
  AND (fp.is_deleted = false OR fp.is_deleted IS NULL)
  AND (@Search = '' OR fp.receipt_number ILIKE '%' || @Search || '%'
       OR (COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,'')) ILIKE '%' || @Search || '%'
       OR s.admission_no ILIKE '%' || @Search || '%')
ORDER BY fp.payment_date DESC
LIMIT @PageSize OFFSET @Offset;
```

Use `Offset = (page - 1) * pageSize`. If your schema uses `full_name` on students, replace the name expression with `s.full_name`.

---

## 2. C# Controller (FeesController.cs)

Add a GET action:

```csharp
[HttpGet("payments")]
[Authorize(Policy = "Fees.View")] // or your permission
public async Task<IActionResult> GetPayments(
    [FromQuery] int page = 1,
    [FromQuery] int pageSize = 20,
    [FromQuery] string? search = null)
{
    if (_tenantContext.SchoolId is null)
        return BadRequest(ApiResponse.Fail("Tenant context missing.", ErrorCodes.BusinessRule));

    var result = await _feeService.GetPaymentsAsync(_tenantContext.SchoolId.Value, page, pageSize, search);
    return Ok(result);
}
```

---

## 3. Service (IFeeService + FeeService)

**Interface:**

```csharp
Task<PaymentsListResponseDto> GetPaymentsAsync(Guid schoolId, int page, int pageSize, string? search);
```

**DTO:**

```csharp
public class PaymentsListResponseDto
{
    public bool Success { get; set; } = true;
    public List<PaymentListItemDto> Data { get; set; } = new();
    public long TotalCount { get; set; }
    public decimal TotalCollected { get; set; }
}

public class PaymentListItemDto
{
    public Guid Id { get; set; }
    public string ReceiptNumber { get; set; } = "";
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = "";
    public string AdmissionNo { get; set; } = "";
    public decimal AmountPaid { get; set; }
    public string PaymentMethod { get; set; } = "cash";
    public DateTime PaymentDate { get; set; }
}
```

**Implementation (Dapper, two queries):**

```csharp
public async Task<PaymentsListResponseDto> GetPaymentsAsync(Guid schoolId, int page, int pageSize, string? search)
{
    var searchTerm = search ?? "";
    var offset = (Math.Max(1, page) - 1) * Math.Max(1, pageSize);

    using var conn = await _connectionFactory.CreateConnectionAsync();

    const string totalsSql = @"
        SELECT COUNT(*)::bigint AS TotalCount, COALESCE(SUM(fp.amount_paid), 0) AS TotalCollected
        FROM fee_payments fp
        LEFT JOIN students s ON s.id = fp.student_id AND s.school_id = fp.school_id
        WHERE fp.school_id = @SchoolId
          AND (fp.is_deleted = false OR fp.is_deleted IS NULL)
          AND (@Search = '' OR fp.receipt_number ILIKE '%' || @Search || '%'
               OR (COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,'')) ILIKE '%' || @Search || '%'
               OR COALESCE(s.admission_no,'') ILIKE '%' || @Search || '%')";
    var totals = await conn.QueryFirstOrDefaultAsync<(long TotalCount, decimal TotalCollected)>(totalsSql,
        new { SchoolId = schoolId, Search = searchTerm });

    const string listSql = @"
        SELECT fp.id AS Id, fp.receipt_number AS ReceiptNumber, fp.student_id AS StudentId,
               TRIM(COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,'')) AS StudentName,
               COALESCE(s.admission_no,'') AS AdmissionNo, fp.amount_paid AS AmountPaid,
               COALESCE(fp.payment_method,'cash') AS PaymentMethod, fp.payment_date AS PaymentDate
        FROM fee_payments fp
        LEFT JOIN students s ON s.id = fp.student_id AND s.school_id = fp.school_id
        WHERE fp.school_id = @SchoolId
          AND (fp.is_deleted = false OR fp.is_deleted IS NULL)
          AND (@Search = '' OR fp.receipt_number ILIKE '%' || @Search || '%'
               OR (COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,'')) ILIKE '%' || @Search || '%'
               OR COALESCE(s.admission_no,'') ILIKE '%' || @Search || '%')
        ORDER BY fp.payment_date DESC
        LIMIT @PageSize OFFSET @Offset";
    var items = await conn.QueryAsync<PaymentListItemDto>(listSql,
        new { SchoolId = schoolId, Search = searchTerm, PageSize = pageSize, Offset = offset });

    return new PaymentsListResponseDto
    {
        Data = items.ToList(),
        TotalCount = totals.TotalCount,
        TotalCollected = totals.TotalCollected
    };
}
```

If your `students` table has `full_name` instead of `first_name`/`last_name`, use `s.full_name` in both SQL strings.

---

## 4. Response shape (what the frontend expects)

Return JSON like:

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "receiptNumber": "RCP-2025-0001",
      "studentId": "uuid",
      "studentName": "Student Full Name",
      "admissionNo": "ADM001",
      "amountPaid": 5000,
      "paymentMethod": "cash",
      "paymentDate": "2025-03-01T00:00:00Z"
    }
  ],
  "totalCount": 42,
  "totalCollected": 210000
}
```

The frontend accepts camelCase or PascalCase and uses `data`, `totalCount`, and `totalCollected` so the payment list and stats show correctly.

---

## 5. Checklist

- [ ] Add or adjust `fee_payments` table so it has `school_id` (and optional `payment_method`, `is_deleted`).
- [ ] Create `fn_fee_payments_list` (or equivalent) in PostgreSQL, filtering by `school_id` and optional search.
- [ ] Add `GetPaymentsAsync` to `IFeeService` and `FeeService`.
- [ ] Add `GET /fees/payments` in `FeesController` with query params `page`, `pageSize`, `search`.
- [ ] Return `PaymentsListResponseDto` (or equivalent) with `data`, `totalCount`, `totalCollected`.

After this, the Fee Payments page will load payment history and show “Total Collected” and “Payment count” from the API.
