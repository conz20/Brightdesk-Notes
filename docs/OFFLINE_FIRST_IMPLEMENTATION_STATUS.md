# Brightdesk Notes — Offline-First and Rust Implementation Status

**Repository:** `Brightdesk-Notes`  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## Rust native support inventory

No Rust Cargo workspace or `src/rust-engine.js` wrapper is currently present on main. Existing JavaScript notebook, note, attachment and search services remain the current implementation.

**Candidate workload to profile:** Profile full-notebook local text indexing/search preparation, large page/section operations and attachment metadata/content preflight. Keep all text and attachment processing local; only add Rust after measuring the real workload.

Required outcome:
- Add a small Rust N-API component only if benchmarks show a meaningful benefit for local notebook/search or attachment operations.
- Keep existing JavaScript notebook and attachment service semantics as the compatibility baseline.
- Keep an equivalent JavaScript fallback and make native packaging/loading explicit in release tests.
- Rust processing must remain local, bounded, deterministic and network-free.
- Benchmark using synthetic or properly licensed local notebook fixtures; never upload or log real customer note content.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, organise, save, close and reopen notebooks | Not yet evidenced | Outstanding |
| Product workflow: notebooks, section groups, sections, pages/subpages, local search and attachments offline | Not yet evidenced | Outstanding |
| Local import/export and attachment processing | Not yet evidenced | Outstanding |
| Interrupted-save and recovery/version restore | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No note text, attachment contents, filenames or paths leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Notebook migrations and backups preserve existing data offline | Not yet evidenced | Outstanding |
| Rust native operation, JS parity/fallback and actual notebook/search call site | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and Node/N-API integration tests | Not yet evidenced | Outstanding |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

Record repository, full commit SHA, build/version, OS/version/architecture, network isolation method, test procedure, result, benchmark and CI/report link. Use synthetic data and keep personal notes, attachment content and private paths out of logs.

No feature may be marked complete solely because its design or documentation exists.
