# Security Specification & Threat Model

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}/business/{docId}`, `/users/{userId}/dailySummaries/{dateKey}`, and `/users/{userId}/entries/{entryId}` belongs exclusively to `userId` (`ownerId == userId == request.auth.uid`) with verified email (`request.auth.token.email_verified == true`).
2. **No Negative Inventory or Totals**: `currentStock`, `totalProduced`, `totalSold`, `totalWastage`, `totalRevenue`, `producedQty`, `soldQty`, `wastageQty`, `revenue`, `salesCount` must all be non-negative numbers within sane bounds (`<= 10000000`).
3. **Sale Price Integrity**: For `type == 'sale'`, `quantity >= 1`, `unitPrice >= 1`, `totalAmount == quantity * unitPrice`, `paymentMethod in ['Cash', 'GCash', 'Maya', 'Credit']`, and `reason == 'None'`.
4. **Production & Wastage Integrity**: For `type == 'production'`, `unitPrice == 0`, `totalAmount == 0`, `paymentMethod == 'N/A'`, `reason == 'None'`. For `type == 'wastage'`, `unitPrice == 0`, `totalAmount == 0`, `paymentMethod == 'N/A'`, `reason in ['Cracked', 'Spoiled', 'Personal', 'Other']`.
5. **Immutable Server Timestamps & Owner**: `createdAt == request.time` on create; `updatedAt == request.time` on create/update; `ownerId` cannot change after creation.
6. **Path & Length Hardening**: All path variables match `^[a-zA-Z0-9_-]+$` (or `^\d{4}-\d{2}-\d{2}$` for `dateKey` and `'state'` for `docId`), and `note.size() <= 160`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Anonymous or unauthenticated client attempts to create a `LedgerEntry` under `/users/u1/entries/e1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to initialize `/users/u1/business/state` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Read/List**: User `u2` attempts to `get` or `list` `/users/u1/entries` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User `u1` creates `/users/u1/entries/e1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: User `u1` creates `/users/u1/business/state` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Negative Inventory Injection**: User `u1` updates `/users/u1/business/state` with `currentStock: -10` -> `PERMISSION_DENIED`.
7. **Sale Revenue Forgery**: User `u1` creates a `'sale'` entry with `quantity: 10`, `unitPrice: 15`, `totalAmount: 9999` (mismatch) -> `PERMISSION_DENIED`.
8. **Type Poisoning**: User `u1` updates `/users/u1/business/state` setting `unitPrice: "fifteen"` -> `PERMISSION_DENIED`.
9. **Resource Exhaustion / Giant Note**: User `u1` creates `/users/u1/entries/e1` with `note` of 2,000 characters -> `PERMISSION_DENIED`.
10. **Path Poisoning (Oversized ID)**: User `u1` writes to `/users/u1/entries/` + 200-char ID or invalid chars (`../`) -> `PERMISSION_DENIED`.
11. **Client Timestamp Spoofing**: User `u1` creates `/users/u1/entries/e1` with backdated `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
12. **Immutable Owner Mutation / Ledger Tampering**: User `u1` attempts to `update` an existing immutable `/users/u1/entries/e1` or change `ownerId` on `/users/u1/business/state` -> `PERMISSION_DENIED`.
