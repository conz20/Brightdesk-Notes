# Claude instructions — Brightdesk Notes

@AGENTS.md
@docs/OFFLINE_FIRST_OPTIONAL_ONLINE_REQUIREMENTS.md

For work on this product, the offline-first and optional-online contract is mandatory. Keep the work focused on that contract when it is the task. Inspect the actual implementation, make the required behaviour work end to end, and add automated tests for the offline path, connection loss, reconnection and network/privacy boundaries. Do not mark a requirement complete based on documentation or a prototype. Report any platform that has not been tested as outstanding.

## Application-local implementation and evidence

This is a standalone product repository. Work only in Brightdesk Notes. Brightdesk Suite is a separate task and must not be modified, used as a runtime dependency, or treated as the status authority for this app.

Read `docs/OFFLINE_FIRST_OPTIONAL_ONLINE_REQUIREMENTS.md` and `docs/OFFLINE_FIRST_IMPLEMENTATION_STATUS.md` before changing code.

- Implement actual offline-first notebook behaviour end to end; preserve existing notebook structures, attachments, migration and recovery work.
- Notebook/section/page creation, editing, organisation, local search, attachments, save/export and recovery must work offline.
- Only official Brightdesk update checks and user-directed official Brightdesk language-resource acquisition may use the network. No sharing/cloud-sync/remote service work is included in this task.
- Preserve local work during connection loss and restore optional features without restarting.
- Use Rust only for a measured, CPU-heavy local workload; keep an equivalent JavaScript fallback and ensure Rust has no network access.
- Run focused tests, the repository suite, Rust checks as applicable, and packaged runtime checks for Windows, macOS and Linux.
- Record exact commit, OS/version/architecture, commands, results, benchmark and reports in the local status file.
- Do not modify Brightdesk Suite or another application repository. Do not change unrelated features or toolchain pins.
