# Rust Node-API engine integration

This standalone product builds the Rust engine as a Node-API 8 native library, loaded by Electron's main process. Rust handles bounded source processing, embedding normalization, cosine similarity, and deterministic vector ranking. JavaScript retains UI and provider orchestration.

An explicitly configured embedding provider can supply vectors through the provider-neutral JavaScript adapter. Rust normalizes and ranks them; it does not generate semantic embeddings or call language models. No remote provider, credentials, paid API, or source upload is enabled. External providers require separate approval for data handling, retention, and cost.

The generated native addon is unpacked from ASAR and is not committed. The renderer never loads native code; the context-isolated preload exposes only a read-only capability query. Customer apps do not depend on Brightdesk-AI.

Run `npm run native:build`, `npm run rust:fmt`, `npm run rust:test`, and `npm run rust:check`. CI targets Linux, Windows, and macOS; release readiness requires all platform checks to pass.
