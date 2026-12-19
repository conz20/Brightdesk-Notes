# Claude instructions — Brightdesk Notes

@AGENTS.md
@docs/OFFLINE_FIRST_OPTIONAL_ONLINE_REQUIREMENTS.md

For work on this product, the offline-first and optional-online contract is mandatory. Keep the work focused on that contract when it is the task. Inspect the actual implementation, make the required behaviour work end to end, and add automated tests for the offline path, connection loss, reconnection and network/privacy boundaries. Do not mark a requirement complete based on documentation or a prototype. Report any platform that has not been tested as outstanding.


## Portfolio offline-first evidence reporting

The portfolio-wide evidence record is maintained in [Brightdesk-suite PR #229](https://github.com/conz20/Brightdesk-suite/pull/229), in `docs/architecture/OFFLINE_FIRST_IMPLEMENTATION_TRACKER.md`.

After implementing this product's offline-first behaviour:
- Record the exact repository commit SHA and tested Windows, macOS and Linux OS versions.
- Record the actual offline-launch, local-workflow, disconnect/reconnect, recovery, installed-resource and network/privacy-boundary test results, with CI or report links.
- Update only this product's row in the Suite tracker when the evidence is available. Do not mark a platform or product verified without the required passing evidence.
- If you cannot update the Suite repository, provide the complete evidence and proposed tracker-row update in your handoff, and leave the product status as **Not yet evidenced**.

The central tracker is the portfolio status authority. A local test report does not automatically mean the overall product is verified.


Use the Suite's repeatable [offline-first test execution matrix](https://github.com/conz20/Brightdesk-suite/blob/docs/offline-first-contract-2026-12-19/docs/architecture/OFFLINE_FIRST_TEST_EXECUTION_MATRIX.md) for test IDs OF-001 through OF-013. Execute the procedures against the working product; do not treat this matrix or passing unrelated CI as test evidence.
