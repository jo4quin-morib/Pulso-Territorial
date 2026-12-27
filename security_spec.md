# Security Specification — Observatorio Socioecológico de Chile (Foro & Grafo de Ideas)

## 1. Data Invariants
1. **Identity Integrity**: Every `Notebook` and `Connection` must set `authorId == request.auth.uid` on creation; `authorId` and `createdAt` are immutable after creation.
2. **Verified Users**: All mutations (`create`, `update`, `delete`) require `request.auth != null && request.auth.token.email_verified == true`.
3. **No PII in Public Collections**: Neither `/notebooks` nor `/connections` accepts email, phone, or address fields; strict `keys().hasOnly(...)` blocks shadow/PII fields.
4. **Strict Size & Array Bounds**: Every string has explicit `.size()` bounds (`title <= 140`, `summary <= 280`, `body <= 12000`, `note <= 240`, `authorName <= 80`), `tags.size() <= 8`, and `linkedIds.size() <= 25`.
5. **Referential Integrity**: A `Connection` cannot be a self-loop (`sourceId != targetId`), and both `sourceId` and `targetId` must either be a canonical node ID (`P01..P09`, `ref-*`) or an existing document in `/notebooks`.
6. **Temporal Integrity**: `createdAt == request.time` on `create`; `updatedAt == request.time` on `create` and `update`.
7. **Scoped Public List Queries**: `allow list` explicitly requires `resource.data.visibility == 'public'` so clients must scope queries with `where('visibility', '==', 'public')`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/notebooks/nb1` without auth token.
2. **Unverified Email Create**: Create `/notebooks/nb2` with `auth.token.email_verified == false`.
3. **Identity Spoofing**: Create `/notebooks/nb3` with `authorId: "victim_uid"` while signed in as `"attacker_uid"`.
4. **Shadow / Ghost Field Injection**: Create `/notebooks/nb4` containing extra key `isAdmin: true` or `email: "leak@example.com"`.
5. **ID Poisoning**: Create `/notebooks/<150-char-invalid-id-with-spaces>` violating `isValidId()`.
6. **Oversized Body DoW**: Create `/notebooks/nb5` with `body` length `15000` (> 12000 limit).
7. **Unbounded Array Injection**: Create `/notebooks/nb6` with `linkedIds` containing 30 items (> 25 limit) or non-string element `[123]`.
8. **Client-Forged Timestamp**: Create `/notebooks/nb7` with `createdAt` set to a past client timestamp (`!= request.time`).
9. **Unauthorized Edit**: Update `/notebooks/nb_alice` by signed-in non-owner `"bob_uid"`.
10. **Immutable Field Tampering**: Owner updates `/notebooks/nb_alice` attempting to change `createdAt` or `authorId`.
11. **Self-Loop / Orphan Connection**: Create `/connections/c1` with `sourceId == targetId` or referencing nonexistent `/notebooks/does_not_exist`.
12. **Blanket Unfiltered List / Non-Public Visibility**: Create `/notebooks/nb8` with `visibility: "private"` or list `/notebooks` without `visibility == 'public'`.
