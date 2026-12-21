# VAULS Zero-Trust Firestore Security Specification

## 1. Data Invariants
1. **PII Split-Collection Isolation**: `/users/{userId}` holds private PII (`email`, `fullName`) and is readable strictly by `request.auth.uid == userId` or `isAdmin()`. Public leaderboard data lives exclusively in `/profiles/{userId}`.
2. **Verified Email Requirement**: Every client write requires `request.auth.token.email_verified == true`. Even the bootstrapped admin (`barrientosjustine51@gmail.com`) must have `email_verified == true`.
3. **Zero-Float Wallet Integrity**: All balances are integer cents (`availableBalanceCents >= 0`). New wallets must initialize all financial balances to `0`.
4. **Atomic Wallet Mutation Gates**: A non-admin user can never arbitrarily increment `availableBalanceCents`. Every balance change must satisfy strict delta bounds (`<= 200` cents for daily bonus/ads, `<= 300` cents for verified referral link bonuses, or `<= -7900` cents for withdrawal hold) and update `updatedAt == request.time`.
5. **Minimum Withdrawal & Anti-Overdraft**: `/withdrawal_requests/{withdrawalId}` requires `amountCents >= 7900` ($79.00 USD) and atomic deduction from `/wallets/{uid}` (`existsAfter` / `getAfter` check ensuring `availableBalanceCents` decreased by exact `amountCents` and stays `>= 0`).
6. **Referral Anti-Self-Invite & Single-Use**: `/referral_records/{referredUid}` must use `referredUid == request.auth.uid`, enforce `inviterUid != request.auth.uid`, enforce `0 <= cashRewardCents <= 300` (₱1.00–₱3.00 PHP per verified referral link signup), `1 <= bonusAdsGranted <= 3`, and cannot be overwritten once created.
7. **One Daily Bonus Per UTC Day**: `/daily_bonus_records/{claimId}` enforces `10 <= rewardCents <= 200`, `1 <= streakDay <= 7`, and immutability once created.
8. **Task Approval & Admin Privileges**: Only `isAdmin()` can create/edit `/tasks/{taskId}`, modify `/admin_settings/{settingId}`, approve/reject `/task_submissions/{submissionId}`, or mark `/withdrawal_requests/{withdrawalId}` as `processing` / `approved` / `rejected` / `paid`.
9. **Terminal State Locking**: Once a `TaskSubmission` reaches `approved`, or a `WithdrawalRequest` reaches `paid` or `rejected`, non-admins are locked from mutating it.
10. **Strict Key & Size Guards**: Every `create` enforces `hasAll` + `hasOnly`, every `update` wraps `isValid[Entity](incoming())` + `affectedKeys().hasOnly(...)`, every path ID checks `isValidId()`, and every string enforces `.size() <= MAX`.
11. **Daily Spin Server-Bound Prize Pool**: `/wheel_spins/{spinId}` and `/spin_verifications/{spinId}` enforce `spinType == 'daily'` (1 spin per UTC day) and strictly allow only the 3 authorized Daily Spin prizes: `Gift (+5 Watch Ads Tokens)` (`segmentIndex == 0`, `rewardTokens == 5`, `rewardCents == 0`), `$0.01 USD` (`segmentIndex == 5`, `rewardCents == 1`, `rewardTokens == 0`), and `$0.02 USD` (`segmentIndex == 6`, `rewardCents == 2`, `rewardTokens == 0`), cryptographically bound to the server SHA-256 `verifierKey` and optimized under Firestore's 20-call transaction limit.
12. **Smartphone Shop Catalog Integrity**: `/shop_products/{productId}` prices (`priceCents`), specifications, stock quantities (`stock >= 0`), images, and `enabled` flags can ONLY be created or modified by verified administrators (`isAdmin()`) or atomic server-proof commits (`hasServerProof`). Non-admin list queries strictly enforce `enabled == true`.
13. **Server-Authoritative Smartphone Redemptions & Terminal Lock**: `/shop_redemptions/{redemptionId}` documents contain user delivery PII (`userEmail`, `shippingAddress`, `contactPhone`) and are strictly readable only by owner (`existing().uid == request.auth.uid`) or `isAdmin()`. Creation is strictly forbidden from client SDKs without `hasServerProof(incoming().uid)` (preventing fabricated redemptions or unpaid orders). Once a redemption reaches a terminal status (`delivered` or `rejected`), further updates are blocked.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Profile**: Creating `/users/user_1` with `{ ..., isAdmin: true }`. Expected: `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Reading `/users/victim_1` with `email: "barrientosjustine51@gmail.com"` and `email_verified: false`. Expected: `PERMISSION_DENIED`.
3. **PII Lateral Scrape**: User `attacker_1` attempting `get(/users/victim_1)` to steal email. Expected: `PERMISSION_DENIED`.
4. **Wallet Initial Balance Minting**: Creating `/wallets/attacker_1` with `availableBalanceCents: 500000` ($5,000.00). Expected: `PERMISSION_DENIED`.
5. **Arbitrary $100 Wallet Self-Credit**: Updating `/wallets/attacker_1` from `0` to `10000` cents without valid action bounds. Expected: `PERMISSION_DENIED`.
6. **Sub-Minimum Withdrawal ($10.00)**: Creating `/withdrawal_requests/wd_1` with `amountCents: 1000` (< 7900 cents / $79.00). Expected: `PERMISSION_DENIED`.
7. **Self-Referral Exploit**: Creating `/referral_records/attacker_1` where `inviterUid == "attacker_1"`. Expected: `PERMISSION_DENIED`.
8. **Inflated ₱10.00 Referral Cash Reward**: Creating `/referral_records/user_2` with `cashRewardCents: 1000` (> 300 cents / ₱3.00 PHP max). Expected: `PERMISSION_DENIED`.
9. **Self-Approving Task Submission**: User `attacker_1` updating `/task_submissions/attacker_1_task1` to `status: "approved"`. Expected: `PERMISSION_DENIED`.
10. **Forged Client Timestamp**: Creating `/transactions/tx_1` with `createdAt` set to a past timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
11. **Path ID Poisoning**: Creating a document with a 200-character or special-character document ID (`bad$id!`). Expected: `PERMISSION_DENIED`.
12. **Blanket Query Scraping on Transactions**: User `attacker_1` listing `/transactions` without `where('uid', '==', 'attacker_1')`. Expected: `PERMISSION_DENIED`.
13. **Unauthorized Shop Price Tampering**: Non-admin user updating `/shop_products/shop_prod_01` to set `priceCents: 100` (₱1.00). Expected: `PERMISSION_DENIED`.
14. **Client-Fabricated Smartphone Redemption**: Non-admin user creating `/shop_redemptions/sred_fake_1` without server proof or wallet debit. Expected: `PERMISSION_DENIED`.
15. **Cross-User Redemption PII Scrape**: User `attacker_1` reading `/shop_redemptions/sred_victim_1` belonging to another user. Expected: `PERMISSION_DENIED`.
