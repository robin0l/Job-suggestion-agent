# CareerRadar AI Security Specification

## 1. Data Invariants
- **Strict Ownership**: Every document in `users`, `candidate_profiles`, `jobs`, `companies`, `job_sources`, `job_matches`, `applications`, `recruiter_contacts`, `search_history`, `notifications`, and `scan_history` belongs strictly to a single authenticated, email-verified user (`request.auth.uid`).
- **PII Isolation**: User email, notification preferences, candidate profile, and application notes are never readable by other users (`allow get, list` strictly checks `resource.data.ownerId == request.auth.uid` or `userId == request.auth.uid`).
- **Immortal Fields**: `ownerId` and `createdAt` cannot be modified after creation (`incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt`).
- **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time`.
- **No Shadow Fields**: Every `create` verifies both `hasAll([...])` and `hasOnly([...])`; every `update` uses action-based `affectedKeys().hasOnly([...])` branches wrapped by `isValid[Entity](incoming())`.
- **Path Variable Hardening**: All single-document `get`, `create`, `update`, `delete` rules enforce `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
- **Bounded Lists**: Arrays (`technicalSkills`, `requiredSkills`, `history`, etc.) are strictly bounded (`<= 40` or `<= 50`) and type-checked on first element when non-empty.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read**: User B attempts `get /jobs/{userAJobId}` -> DENIED (`resource.data.ownerId == request.auth.uid`).
2. **Unscoped List Scrape**: User B attempts `list /applications` without `where('ownerId', '==', userB)` -> DENIED (`allow list` requires `resource.data.ownerId == request.auth.uid`).
3. **Identity Spoofing on Create**: User B attempts `create /jobs/job_1` with `ownerId: userA` -> DENIED (`incoming().ownerId == request.auth.uid`).
4. **Unverified Email Write**: User with `email_verified: false` attempts `create /candidate_profiles/{uid}` -> DENIED (`isEmailVerified()`).
5. **Shadow Field Injection**: User A attempts `create /jobs/job_2` including extra `isSystemVerified: true` -> DENIED (`hasOnly(...)`).
6. **Owner Hijack on Update**: User A attempts `update /applications/app_1` changing `ownerId` to User B -> DENIED (`incoming().ownerId == existing().ownerId` and `affectedKeys().hasOnly(...)`).
7. **Timestamp Forgery**: User A attempts `create /scan_history/scan_1` with backdated `createdAt` -> DENIED (`incoming().createdAt == request.time`).
8. **ID Poisoning**: User A attempts `create /jobs/aaaa...1500chars` -> DENIED (`isValidId(jobId)`).
9. **Array Exhaustion**: User A attempts `update /candidate_profiles/{uid}` with 500 items in `technicalSkills` -> DENIED (`data.technicalSkills.size() <= 40`).
10. **Type Poisoning on Whitelisted Update**: User A attempts `update /applications/app_1` setting `status: 12345` -> DENIED (`isValidApplication(incoming())`).
11. **Terminal/Duplicate Prevention**: Application doc IDs are keyed deterministically by `${uid}_${jobId}` and `jobId` is immutable after creation (`incoming().jobId == existing().jobId`), preventing duplicate tracking records for the same job.
12. **PII Leak on Users Collection**: User B attempts `get /users/{userA}` -> DENIED (`userId == request.auth.uid`).
