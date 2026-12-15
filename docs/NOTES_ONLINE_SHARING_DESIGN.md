# ADR-NOTES-ONLINE-001: Optional secure notebook sharing and synchronisation

- **Status:** Proposed for implementation planning
- **Date:** 12 December 2026
- **Scope:** Brightdesk Notes only. This does not change the network policy of the other Brightdesk products.

## Context

Brightdesk Notes is local-first today. Users can continue to create, edit, search, export and back up notebooks without signing in or connecting to the internet. The product now has local notebook, section, page and attachment structures, plus Owner, Editor and Viewer permission metadata.

The product requirement is to optionally synchronise selected notebooks between a person's computers and share selected notebooks or pages with other people. A permission name saved in a local file is not proof of identity and is not sufficient security for a shared service. The server must authenticate principals and enforce permissions on every read and write.

## Decision proposal

This is a design document only. No online API, identity store, sync daemon, encrypted upload, invitation flow or collaboration backend is implemented by the current review branch.

Keep offline mode as the default and make online sharing a per-notebook, explicit opt-in. The owner must be able to keep using all local features when online mode is disabled or unavailable.

The first online release should provide asynchronous sync and controlled sharing, not simultaneous live co-authoring. Concurrent edits to the same page must be preserved as separate revisions or conflict copies; never silently use last-write-wins.

## Identity and invitations

- Use passwordless passkeys (WebAuthn) as the primary online identity credential. Do not introduce a conventional password database.
- Email addresses may be used only to route an invitation and verify the invitee; they are not a substitute for authenticating the invitee.
- An invitation is scoped to a specific notebook or resource, a role, an expiry and a single verified principal. It is single-use and revocable.
- Local aliases such as "Alex" remain descriptive metadata until bound to a verified online principal.
- A shared online identity is optional and separate from local offline use. It must not become a mandatory Brightdesk-wide customer account or profile.

## Permissions and enforcement

- Roles: Owner, Editor and Viewer.
- Owner can read, edit and manage access. Editor can read and edit. Viewer can read only.
- Notebook access is required before a section or page grant can be applied.
- Section/page rules may reduce inherited access but cannot elevate it.
- The server repeats the same permission calculation for every notebook read, revision read, attachment download, write, rename, delete, invitation and key-envelope operation. Renderer-side checks are only convenience controls.
- At least one Owner must remain. Transfer of ownership requires explicit confirmation and a successful new-owner acceptance.
- Revocation blocks future requests and future key-envelope access. It cannot erase content already downloaded or copied by a recipient; the UI must explain this limitation.

## Encryption and data handling

- Use TLS 1.3 for transport.
- Generate a random per-notebook data-encryption key on the owner's device. Encrypt page data, revision content and attachment bytes client-side using an authenticated encryption mode before upload.
- Store only encrypted content blobs, encrypted attachment blobs, minimal routing metadata, revision identifiers and permission metadata on the service.
- Wrap notebook keys to the public keys of authorised devices/principals. A recipient receives a key envelope only after server-side authorisation.
- Rotate the notebook key when access is revoked, and re-encrypt the current notebook snapshot and future changes. Previously downloaded copies remain outside the owner's control.
- Backups must preserve encrypted data and key envelopes, and deletion requests must cover live storage, object storage, indexes and backup expiry.
- Never log note bodies, attachment bytes, titles, invitation tokens, passkey challenge material or encryption keys. No advertising, analytics, telemetry, crash reporting or external AI processing.

Cryptographic algorithms and key-envelope formats must be selected from maintained, independently reviewed standards and libraries before implementation. Do not invent a proprietary cipher or key exchange.

## Sync protocol

- Each local change is an immutable operation with a unique operation ID, notebook ID, resource ID, device ID, base revision, causal sequence and encrypted payload.
- A device keeps a durable local outbox. Sync uploads pending operations and downloads authorised remote operations. Offline edits remain available locally.
- Server revisions form an explicit parent/child graph. If two devices modify the same page from the same base, preserve both branches and create a conflict copy or ask the user to compare them.
- Attachments upload as encrypted blobs with size limits and content hashes. A page reference is committed only after the encrypted blob is confirmed stored.
- The first release does not promise real-time co-editing, cursor presence or live awareness. Those are a separate design decision.

## Service boundary

The future service is a Brightdesk-operated backend dedicated to Notes sharing and sync. It is not a new customer desktop product and must not become a runtime dependency for offline mode. It exposes an authenticated API for device registration, notebook metadata, encrypted operations, invitations, permission changes, encrypted attachments, key envelopes, export and deletion.

The service must be deployable and operated independently of a developer's Mac. Customer clients must connect only to official Brightdesk endpoints. A service outage must not block local editing, local export or local project backup.

## Rollout plan

1. Threat model, identity/key management review and abuse cases.
2. API and encrypted data-format specification; protocol versioning and migration rules.
3. Isolated service implementation and automated security tests.
4. Client pairing and single-device sync using a test service.
5. Multi-device conflict tests with airplane-mode/reconnect scenarios.
6. Verified invitations and Viewer/Editor access enforcement.
7. Revocation, key rotation, ownership transfer, export and deletion tests.
8. Independent security review and opt-in beta.
9. Production enablement only after recovery, backup/restore and incident runbooks exist.

## Required security tests

- A Viewer cannot read an Editor-only resource, upload an operation or retrieve an attachment.
- A revoked principal cannot obtain new revisions, blobs or key envelopes.
- An expired, reused, altered or wrong-notebook invitation is rejected.
- A page-only grant cannot bypass notebook/section access.
- Concurrent edits from offline devices are both preserved.
- Corrupt ciphertext, wrong key envelopes, altered hashes and replayed operation IDs are rejected.
- A failed or partial sync never deletes the only local copy.
- An owner can export all local and encrypted shared data before account closure.
- Deletion and backup-expiry behaviour is documented and tested.

## Consequences

**Positive:** Local-only customers retain a private offline product. Shared notebooks gain explicit identity, server-side access checks, encryption, revocation and conflict handling.

**Negative:** The optional service requires operational cost, security maintenance, incident response, data-protection work and ongoing support. Passkey recovery and multi-device key recovery require careful user experience and documented trade-offs.

## Not included in the first shared release

Real-time collaborative editing, anonymous public links, unrestricted shared folders, third-party cloud drives, external AI, telemetry and mandatory sign-in for local notebooks.


## Product-owner constraints: separate modes and first-party sharing

The following product constraints are mandatory additions to this proposal:

- **Offline mode and Online mode are two separate, clearly labelled modes.** Offline is the complete local mode and remains usable without internet, identity verification or the sharing service. Online is optional and enabled per notebook only after the owner chooses to share or synchronise it.
- The owner may prepare local Owner/Editor/Viewer permission intent while offline. Those local entries are not authentication. When Online mode is enabled, each person must accept an invitation and bind to a verified cryptographic identity before the service treats the entry as a grant.
- The first-party Brightdesk Notes service is the only supported online sharing/synchronisation destination. Do not integrate OneDrive, Dropbox, Google Drive, iCloud Drive, Nextcloud or another third-party consumer file-sync provider as a storage or sharing mechanism. In particular, do not copy NoteCraft's local cloud-folder discovery as a substitute for online sharing.
- No paid customer edition, subscription, tier, trial or billing flow is permitted. The service is Brightdesk-operated infrastructure for Brightdesk Notes; it must not become an additional customer product. Offline Notes must never depend on its availability.
- Do not require a general Brightdesk customer account or password to create or use offline notebooks. Any online identity mechanism exists only to authenticate a person/device for an explicitly shared notebook.
- Limit desktop support to Windows, macOS and Linux. Do not expand this work to Android, iOS or browser editions.
- Do not expose anonymous public sharing links in the first release. Start with invitations to verified people, scoped permissions, expiry and revocation.
- The first online milestone is durable asynchronous multi-device synchronisation and controlled sharing. Simultaneous live co-authoring remains a later feature requiring its own conflict, presence and security design.

## Additional Notes feature gaps from reference review

The implementation checklist in [NOTES_REFERENCE_GAP_AND_DELIVERY_CHECKLIST.md](NOTES_REFERENCE_GAP_AND_DELIVERY_CHECKLIST.md) is the source of truth for the wider Notes delivery scope. The additional compatible features to assess are OneNote import, Joplin `.jex` import, safe rich-format clipboard paste, page appearance/templates, proofing, local dictation and native desktop print/send-to workflows. Import work is read-only with respect to source formats: Brightdesk Notes does not need to write proprietary OneNote files.

The `onenote.rs` project is MPL-2.0 licensed. Any dependency use or code adaptation requires a licence and attribution review before it is considered. Reference review does not authorise copying its implementation into Brightdesk.
