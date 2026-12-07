# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Teacher Ownership Invariant**: A `/classrooms/{classCode}` document can only be created, updated, or deleted by the authenticated user whose `request.auth.uid` matches `teacherUid` and whose email is verified (`request.auth.token.email_verified == true`).
2. **Class Code Integrity**: Every classroom document ID `{classCode}` must match `^[A-Z0-9]{6}$` and strictly equal `incoming().classCode`.
3. **Immutable Provenance**: `classCode`, `teacherUid`, and `createdAt` cannot be changed once a classroom is created.
4. **PII Isolation**: Teacher email addresses live exclusively in `/teachers/{teacherId}` and are readable/writable only by `request.auth.uid == teacherId`. Classroom documents expose only a non-PII `teacherName` display label.
5. **No Blanket Collection Listing**: Listing `/classrooms` is restricted to `resource.data.teacherUid == request.auth.uid`, preventing enumeration of active class codes by unauthenticated or non-owning users. Students join only via exact `get` on `/classrooms/{classCode}`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated `create` on `/classrooms/AB12CD`.
2. Authenticated `create` on `/classrooms/AB12CD` with `email_verified: false`.
3. Authenticated `create` on `/classrooms/AB12CD` setting `teacherUid` to another user's UID.
4. Authenticated `create` on `/classrooms/invalid-id-too-long` (fails `isValidClassCode`).
5. Authenticated `create` on `/classrooms/AB12CD` injecting extra shadow field `isAdmin: true` (fails `hasOnly`).
6. Authenticated `create` on `/classrooms/AB12CD` forging `createdAt` instead of `request.time`.
7. Non-owner authenticated `update` on `/classrooms/AB12CD` toggling `isActive: false`.
8. Owner `update` on `/classrooms/AB12CD` attempting to mutate `teacherUid` or `createdAt`.
9. Owner `update` on `/classrooms/AB12CD` setting `title` to a 500-character string (exceeds `maxLength: 120`).
10. Unauthenticated or non-owner `list` query on `/classrooms`.
11. Non-owner authenticated `get` on `/teachers/{otherTeacherId}` attempting to read PII email.
12. Unauthenticated `delete` on `/classrooms/AB12CD`.
