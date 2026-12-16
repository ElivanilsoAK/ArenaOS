# ARENA OS — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **PII Isolation (`users/{uid}`)**: Only the authenticated owner (`request.auth.uid == uid` with `email_verified == true`) may read, create, or update their user profile. No collection-wide `list` is permitted.
2. **Ownership Integrity (`championships/{championshipId}`)**: Every championship MUST have `ownerId == request.auth.uid` on create and `ownerId` is immutable forever. Public spectators may read (`get` / `list`) ONLY documents where `resource.data.isPublic == true`.
3. **Master Gate Subcollections (`players`, `matches`)**: Every read/write to `players/{playerId}` and `matches/{matchId}` verifies parent championship existence and ownership (`get(/databases/$(database)/documents/championships/$(championshipId)).data`).
4. **Strict Keys & Schema Boundaries**: Every entity enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` per action on update, `.size()` checks on every string and list, and `isValidId()` on every single-document path variable.
5. **Temporal Integrity**: `createdAt == request.time` on create (and immutable thereafter); `updatedAt == request.time` on every create and update.
6. **Terminal State Locking**: Once a championship or match reaches `status == 'completed'`, regular updates are blocked (only bootstrapped admin override can repair).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Shadow Field Injection on Championship Create**: `{ ...validChampionship, isAdmin: true }` -> Blocked by `hasOnly`.
2. **Identity Spoofing (`ownerId` mismatch)**: `{ ...validChampionship, ownerId: "other-uid" }` -> Blocked by `incoming().ownerId == request.auth.uid`.
3. **Unverified Email Write**: Auth token with `email_verified: false` attempting `create` on `/championships/champ-1` -> Blocked by `isVerifiedUser()`.
4. **ID Poisoning**: Creating `/championships/invalid id with spaces and $$$` or 200-char ID -> Blocked by `isValidId(championshipId)`.
5. **PII Leakage (`users/{otherUid}`)**: Authenticated User A calling `get` on `/users/userB` -> Blocked by `isOwner(uid)`.
6. **Client Timestamp Forgery**: `{ ...validChampionship, createdAt: "2020-01-01T00:00:00Z" }` -> Blocked by `incoming().createdAt == request.time`.
7. **Immutable Field Tampering**: Updating `championship.ownerId` or `championship.createdAt` -> Blocked by `affectedKeys().hasOnly(...)` and immutability assertions.
8. **Orphaned Player Write**: Creating `/championships/non-existent/players/p1` -> Blocked by parent `exists()`/`get()` Master Gate.
9. **Cross-Tenant Subcollection Hijack**: User B creating a player inside User A's championship -> Blocked by `parentChampionship(championshipId).ownerId == request.auth.uid`.
10. **Value Poisoning on Update**: Updating `championship.tablesCount` to `999` or `"invalid"` -> Blocked by `isValidChampionship(incoming())`.
11. **Terminal State Violation**: Updating score on a `matches/{matchId}` whose `existing().status == 'completed'` -> Blocked by `existing().status != 'completed'`.
12. **Unbounded Array / Resource Exhaustion**: Writing `players/{playerId}` with 50 items in `unlockedAchievements` or 2MB `photoDataUrl` -> Blocked by `.size() <= 30` and `.size() <= 120000`.
