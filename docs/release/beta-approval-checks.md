# Beta approval checks · #31

Set ApprovalServiceOptions.timeoutMs to a positive integer up to 2147483647 for a local wait limit. Omitting it preserves the existing wait behavior. The host must enforce a request deadline and supervise any blocked process. Local expiration cannot cancel a remote operation.

The transaction bridge can obtain a host-owned AbortSignal by request ID and evidence digest. Register the signal before approval and retain its revoked state across retries. Never mint a fresh signal when the grant is missing. Throw on lookup failure. After apply, use the conservative uncertain mode and reconcile external effects before taking further action.

These tests cover process-local revocation before apply, a repeated revoked grant, revocation before commit, and provider non-response. They do not establish cross-process persistence, remote revocation, or atomic enforcement inside an Adapter. An Adapter must also recheck at the actual write boundary. Re-run alongside #41 before any release decision.

The restart fixture exits after flushing a synthetic execution_uncertain snapshot and before returning a receipt. Two independent readers assess the same transaction, checking one effect and retrySafe=false. This is a test-owned persistent snapshot. It does not make onEvent a mandatory checkpoint or cover failure before persistence, concurrent writers or production recovery.
