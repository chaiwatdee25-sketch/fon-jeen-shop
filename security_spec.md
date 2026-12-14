# Security Specification: ขนมจีนพี่นิดเดียว & น้องสายฝน (Mueang Surin Pre-Order)

## 1. Data Invariants
1. Every order in `/orders/{orderId}` must be authored by a verified authenticated user (`ownerUid == request.auth.uid`, `email_verified == true`) and validated against exact server-side item pricing (`normalSets * 40 + chickenFeetSets * 20 + offalSets * 20`).
2. Delivery fee logic is strictly enforced in rules: orders `>= 90` THB must use `delivery_free` (`0` THB); orders `< 90` THB must use either `pickup_10` (`10` THB) or `delivery_15` (`15` THB).
3. Orders contain PII (`customerName`, `phone`, `locationNote`), so `get` and `list` are strictly restricted to the order owner (`existing().ownerUid == request.auth.uid`) or verified shop admin (`isAdmin()`).
4. Public quota visibility is isolated to `/dailyQuotas/{dateKey}` which stores zero PII and validates capacity bounds (`0 <= reservedSets <= maxSets`).
5. Customers can only cancel their own `pending` orders (`status: 'pending' -> 'cancelled'`). Only `isAdmin()` can transition to `confirmed`, `preparing`, or `delivered`.

## 2. Dirty Dozen Attack Vectors (Expected: PERMISSION_DENIED)
1. Unauthenticated order creation (`request.auth == null`).
2. Unverified email order creation (`email_verified == false`).
3. Identity spoofing (`ownerUid != request.auth.uid` on create).
4. Shadow field injection on order create (e.g., `isFree: true` or `discount: 40`).
5. Price tampering (`subtotal: 1` when `normalSets: 2`).
6. Free delivery bypass (`subtotal: 40, deliveryFee: 0, deliveryMethod: 'delivery_free'`).
7. Non-pending initial status (`status: 'confirmed'` on create by customer).
8. Client-forged timestamp (`createdAt != request.time`).
9. Oversized document ID (`orderId` > 128 chars or invalid characters).
10. Cross-user PII read (`get` or `list` another customer's order).
11. Unprivileged state escalation (`customer` updating order status from `pending` to `confirmed` or modifying `grandTotal`).
12. Email spoofing admin check (`email == 'chaiwatdee25@gmail.com'` with `email_verified == false`).
