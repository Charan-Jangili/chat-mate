# ChatMate AI — Security Specification

## 1. Data Invariants
1. **PII Isolation**: Email addresses, phone numbers, and private settings live strictly under `/users/{userId}`, readable/writable only by `request.auth.uid == userId`.
2. **No Directory Scraping**: `/phoneDirectory/{phoneKey}` allows exact-match `get` by authenticated users only (`allow list: if false`). Users can find friends only if they know their exact phone number.
3. **Master Gate Membership**: Every sub-resource under `/conversations/{convId}` (messages, agents, logs, tasks, comments, events, extractions, reminders) requires membership verified via `/conversations/{convId}/members/$(request.auth.uid)`.
4. **Scoped Inbox Queries**: Users never query `/conversations` globally. Each user lists only `/users/{uid}/conversationRefs`.
5. **Immutable Ownership & Timestamps**: `createdAt`, `createdBy`, `ownerId`, and `uid` cannot be reassigned after creation. All `createdAt` / `updatedAt` fields must match `request.time`.
6. **Verified Accounts**: All write operations require `request.auth.token.email_verified == true`.
7. **Strict Validation**: Every create/update validates required/allowed keys, string sizes, ID regexes, enum sets, and bounded array lengths.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. **PII Scrape**: Non-owner reads `/users/victimUid` -> DENIED.
2. **Phone Enumeration**: Authenticated user runs `list` on `/phoneDirectory` -> DENIED.
3. **Phone Hijack**: User A updates `/phoneDirectory/919999999999` owned by User B -> DENIED.
4. **Ghost Field Injection**: User creates `/conversations/c1/messages/m1` with extra key `isAdminOverride: true` -> DENIED.
5. **Sender Spoofing**: User A creates message in `/conversations/c1/messages/m2` with `senderId: "userB"` -> DENIED.
6. **Cross-Chat Intrusion**: Non-member reads `/conversations/privateChat/messages` -> DENIED.
7. **Agent Hijack**: User B modifies User A's AI agent config in `/conversations/c1/agents/agentA` -> DENIED.
8. **ID Poisoning**: User writes document with 200-char ID or invalid characters (`../bad`) -> DENIED.
9. **Timestamp Forgery**: User creates task with client-supplied `createdAt: "2020-01-01"` -> DENIED.
10. **Value Poisoning**: User updates message `text` with a 10,000-character string -> DENIED.
11. **Unverified Admin Spoof**: Unverified account (`email_verified: false`) writes to `/users/uid` -> DENIED.
12. **Blanket Conversation Scrape**: Authenticated user runs `list` on `/conversations` -> DENIED.
