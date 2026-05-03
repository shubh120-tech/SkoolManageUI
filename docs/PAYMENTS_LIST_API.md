# GET /fees/payments — List payments (for Fee Payments page)

The Fee Payments page needs a **paginated list** of payments so that payment history and stats (Total Collected, Payment count) can be shown. All data must be **scoped by school** (tenant) because many schools share the same database.

## Request

- **Method:** `GET`
- **Path:** `/fees/payments`
- **Query parameters:**

| Parameter   | Type   | Required | Description |
|------------|--------|----------|-------------|
| `page`     | number | Yes      | Page number (1-based). Default: 1. |
| `pageSize` | number | Yes      | Items per page. Default: 20. |
| `search`   | string | No       | Search by receipt number, student name, or admission number. |
| `dateFrom` | string | No       | Optional filter: payments from this date (ISO). |
| `dateTo`   | string | No       | Optional filter: payments until this date (ISO). |

- **Auth:** Use tenant context (e.g. JWT) so the backend filters by **school_id**. Do not return payments from other schools.

## Response (success)

Return **200** with a JSON body in one of these shapes.

### Option A (recommended)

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

### Option B

```json
{
  "success": true,
  "data": {
    "items": [ { ... } ],
    "totalCount": 42,
    "totalCollected": 210000
  }
}
```

### Option C (array at top level)

```json
[
  { "id": "...", "receiptNumber": "...", "studentName": "...", "amountPaid": 5000, "paymentMethod": "cash", "paymentDate": "..." }
]
```

The frontend already handles:
- `data` or `Data`
- `items` or `Items`
- `payments` or `Payments`
- Top-level array
- `totalCount` / `TotalCount` (at top level or inside `data`)
- `totalCollected` / `TotalCollected` (at top level or inside `data`)
- CamelCase and PascalCase for all fields.

## Per-item fields

Each payment object can use **camelCase or PascalCase**. The UI uses:

| Field           | Example   | Used for                |
|-----------------|-----------|--------------------------|
| id / Id         | uuid      | Row key                  |
| receiptNumber   | string    | Receipt No column        |
| studentName     | string    | Student name             |
| admissionNo     | string    | Subtitle under name      |
| amountPaid / amount | number | Amount column            |
| paymentMethod   | string    | Method badge             |
| paymentDate     | ISO date  | Date column              |

## When the endpoint is missing

If `GET /fees/payments` is not implemented or returns 4xx/5xx, the Fee Payments page shows:

- **"Payment list could not be loaded"** and a short note that the backend needs `GET /fees/payments` with pagination and school filter.

Implementing the endpoint as above (with **school_id** filter and pagination) will make the payment details and stats show correctly.
