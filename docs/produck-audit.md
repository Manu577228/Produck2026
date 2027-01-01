# Proofline · Quackathon Produck audit
1 January 2027 · commit [`9569e94`](https://github.com/Manu577228/Produck2026/commit/9569e94c5be7f71fb45dbb333f7d1eada6e943ff)

Public copy of the audit report supplied by the team after the Mac run. Personal workflow UUIDs are consistently replaced by aliases; replace these aliases with your own authorized variant IDs to reproduce the commands. The test results and timings are as supplied, not rerun in GitHub CI.

All three saved plans passed 62/62 backend tests and 4/4 targeted regressions. All three journey records remained **unverified**. Every CLI check returned judgment prompts (exit 2), with zero automated passes and zero failures. No submission, deployment or app edits.

## Recorded v1 results

| Workflow | Status before and after | Successful runs before → after | Suite process (s) | Local plan execution (s) |
|---|---|---:|---:|---:|
| backend-regression-testing | unverified | 0 → 0 | 1.390 | 2.026 |
| backend-workflow-replay | unverified | 1 → 1 | 1.750 | 3.524 |
| saved-workflow-verification | unverified | 0 → 0 | 1.390 | 3.134 |

These local plan durations cover the health probe through the journey read, excluding setup, generation and narrative review. All three ran in one controller invocation within this audit turn. Only the independent sessions below measure agent time.

## Three matched pairs

Each pair repeats the same backend task. Cold means a fresh agent with no supplied workflow. Replay adds the generated backend-regression-testing v1 plan and its checks. Both arms use the same health and suite tools. Each run starts a separate ephemeral Codex CLI session in an empty working directory with the same settings, a new loopback API process and a newly migrated PostgreSQL database. Order was cold first, replay first, cold first.

The monotonic clock starts immediately before launching Codex and stops on process exit after the response. It includes tool discovery, approvals, model latency, health, tests, reporting and any replay plan reading and checks. Both exclude provisioning, prior plan generation and teardown. A turn is one completed Codex JSON turn, not a tool call. Times reflect the prepared harness, not installation or end-to-end workflow acquisition. Shared host and model caches were not flushed.

| Pair | Arm | Tests | Targets | Turns | Total seconds | Suite process seconds |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Cold | 62/62 | 4/4 | 1 | 22.030 | 1.476 |
| 1 | Replay | 62/62 | 4/4 | 1 | 31.394 | 1.354 |
| 2 | Replay | 62/62 | 4/4 | 1 | 34.297 | 1.611 |
| 2 | Cold | 62/62 | 4/4 | 1 | 24.810 | 1.551 |
| 3 | Cold | 62/62 | 4/4 | 1 | 18.813 | 1.296 |
| 3 | Replay | 62/62 | 4/4 | 1 | 35.707 | 1.349 |

Cold totaled **65.653 s** (mean 21.884 s). Replay totaled **101.398 s** (mean 33.799 s). Replay minus cold averaged **+11.915 s**. No improvement in pass count or turns. Three pairs on one task cannot establish a general performance effect.

## Environment and interpretation

The benchmark used the committed backend files from git archive, CPython 3.12.16, temporary dependencies from requirements-test.txt, PostgreSQL 16.2 over a private Unix socket and a loopback API. The untracked audio file in the original checkout was excluded. The archived tree contained no local environment file. The suite command was identical throughout.

```text
PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v
```

The installed find-workflow procedure matched all three session-listed personal variants directly. Each was loaded and generated from its own ID at version 1 with runtime none. No substitutions or network workflow lookup. The two wrapper plans target the first variant, so their nested checks appear separately below. The harness captured the exit status directly and split combined command inputs into individual probes and checks to retain ASK results.

**Manual assessment.** All preflight prompts were satisfied by the matching journey and report, healthy API, compatible imports and 62 tests discovered without loader errors. All result prompts were satisfied by the four named passes, full suite summary and zero exit. The reporting prompts are addressed by separating this judgment from the unchanged journey records. No CLI judgment was submitted or counted as a coded pass.

**Diagnostics and exceptions.** Initial sandbox access to the daemon and database was denied. With local access, doctor reported 17 passes and one warning about a historical Codex task exiting 1. The project interpreter lacked psycopg and Docker was offline. The temporary environment resolved both dependencies. An initial preflight stopped when the harness treated ASK exit 2 as an error. It was rerun from scratch with judgment handling. An excluded cold pilot could not obtain interactive tool approval and executed no suite. All measured sessions used automatic review.

**Timeouts.** No timeout in these CLI checks or measured sessions (90 s per check, 120 s per agent). The committed README’s Workflow verification section separately records a prior hosted HTTP 504 and a later save-review timeout after 300 s. Neither was reproduced or retried here.

## Check transcripts

Commands below identify the variant and stage. Each included one `--input name=value` per generated input, listed at the end. Output is verbatim except for the personal variant UUID aliases. The excluded preflight produced the same before output as the first variant. Each benchmark replay produced byte-identical before, phase and done output to that variant, including exit codes.

### backend-regression-testing v1

Health returned ok. Discovery found 62 tests.

`produck check REGRESSION_VARIANT_ID --before` · exit 2 · 0.082 s

```text
ASK check-1 Is the local API running, and is the project's Python test environment available?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```


```text
test_faq_heading_is_skipped_but_answer_is_kept (test_evidence_check.EvidenceCheckTests.test_faq_heading_is_skipped_but_answer_is_kept) ... ok
test_short_fact_is_kept (test_evidence_check.EvidenceCheckTests.test_short_fact_is_kept) ... ok
test_standalone_markdown_navigation_is_skipped (test_evidence_check.EvidenceCheckTests.test_standalone_markdown_navigation_is_skipped) ... ok
test_version_requires_an_exact_token (test_evidence_check.EvidenceCheckTests.test_version_requires_an_exact_token) ... ok
Ran 62 tests in 1.121s
OK
exit 0
```

`produck check REGRESSION_VARIANT_ID --phase phase-1` · exit 2 · 0.080 s

```text
ASK check-2 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REGRESSION_VARIANT_ID --done` · exit 2 · 0.079 s

```text
ASK check-2 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

### backend-workflow-replay v1

Health returned ok. Discovery found 62 tests.

`produck check REPLAY_VARIANT_ID --before` · exit 2 · 0.082 s

```text
ASK check-1 Are the saved workflow, local API, and project's Python test environment available?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REGRESSION_VARIANT_ID --before` · exit 2 · 0.079 s

```text
ASK check-1 Is the local API running, and is the project's Python test environment available?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REPLAY_VARIANT_ID --phase phase-1` · exit 2 · 0.080 s

```text
ASK check-2 Are the local API and Python environment available, and have any preflight ASK checks been assessed?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```


```text
test_faq_heading_is_skipped_but_answer_is_kept (test_evidence_check.EvidenceCheckTests.test_faq_heading_is_skipped_but_answer_is_kept) ... ok
test_short_fact_is_kept (test_evidence_check.EvidenceCheckTests.test_short_fact_is_kept) ... ok
test_standalone_markdown_navigation_is_skipped (test_evidence_check.EvidenceCheckTests.test_standalone_markdown_navigation_is_skipped) ... ok
test_version_requires_an_exact_token (test_evidence_check.EvidenceCheckTests.test_version_requires_an_exact_token) ... ok
Ran 62 tests in 1.453s
OK
exit 0
```

`produck check REPLAY_VARIANT_ID --phase phase-2` · exit 2 · 0.091 s

```text
ASK check-3 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REGRESSION_VARIANT_ID --phase phase-1` · exit 2 · 0.092 s

```text
ASK check-2 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REGRESSION_VARIANT_ID --done` · exit 2 · 0.096 s

```text
ASK check-2 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REPLAY_VARIANT_ID --phase phase-3` · exit 2 · 0.102 s

```text
ASK check-4 Are manual judgments distinguished from the recorded journey status and successful run count?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REPLAY_VARIANT_ID --done` · exit 2 · 0.206 s

```text
ASK check-3 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
ASK check-4 Are manual judgments distinguished from the recorded journey status and successful run count?
TOTAL: 0 passed, 0 failed, 2 for the agent (nothing here was checked by code)
```

### saved-workflow-verification v1

Health returned ok. Discovery found 62 tests.

`produck check VERIFICATION_VARIANT_ID --before` · exit 2 · 0.086 s

```text
ASK check-1 Is the updated launcher available with access to the saved journey and its report?
ASK check-2 Can the local API be reached and can a compatible Python interpreter and the project test requirements be located?
TOTAL: 0 passed, 0 failed, 2 for the agent (nothing here was checked by code)
```

`produck check REGRESSION_VARIANT_ID --before` · exit 2 · 0.083 s

```text
ASK check-1 Is the local API running, and is the project's Python test environment available?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check VERIFICATION_VARIANT_ID --phase phase-1` · exit 2 · 0.090 s

```text
ASK check-3 Is the exact variant selected, is the local API healthy, and does test discovery succeed without import errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```


```text
test_faq_heading_is_skipped_but_answer_is_kept (test_evidence_check.EvidenceCheckTests.test_faq_heading_is_skipped_but_answer_is_kept) ... ok
test_short_fact_is_kept (test_evidence_check.EvidenceCheckTests.test_short_fact_is_kept) ... ok
test_standalone_markdown_navigation_is_skipped (test_evidence_check.EvidenceCheckTests.test_standalone_markdown_navigation_is_skipped) ... ok
test_version_requires_an_exact_token (test_evidence_check.EvidenceCheckTests.test_version_requires_an_exact_token) ... ok
Ran 62 tests in 1.101s
OK
exit 0
```

`produck check REGRESSION_VARIANT_ID --phase phase-1` · exit 2 · 0.083 s

```text
ASK check-2 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check VERIFICATION_VARIANT_ID --phase phase-2` · exit 2 · 0.083 s

```text
ASK check-4 Do the output and exit status establish the targeted case results, overall suite outcome, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check REGRESSION_VARIANT_ID --done` · exit 2 · 0.085 s

```text
ASK check-2 Do the output and exit status establish the targeted case results, overall suite result, and any failures or errors?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check VERIFICATION_VARIANT_ID --phase phase-3` · exit 2 · 0.080 s

```text
ASK check-5 Does the report identify each judgment-only check and quote the status and count from the final journey listing?
TOTAL: 0 passed, 0 failed, 1 for the agent (nothing here was checked by code)
```

`produck check VERIFICATION_VARIANT_ID --done` · exit 2 · 0.084 s

```text
ASK check-4 Do the output and exit status establish the targeted case results, overall suite outcome, and any failures or errors?
ASK check-5 Does the report identify each judgment-only check and quote the status and count from the final journey listing?
TOTAL: 0 passed, 0 failed, 2 for the agent (nothing here was checked by code)
```

## Final produck journeys

```text
[
  {
    "id": "REGRESSION_VARIANT_ID",
    "familyKey": "backend-regression-testing",
    "version": 1,
    "status": "unverified",
    "successfulRuns": 0,
    "forkedFrom": null
  },
  {
    "id": "REPLAY_VARIANT_ID",
    "familyKey": "backend-workflow-replay",
    "version": 1,
    "status": "unverified",
    "successfulRuns": 1,
    "forkedFrom": null
  },
  {
    "id": "VERIFICATION_VARIANT_ID",
    "familyKey": "saved-workflow-verification",
    "version": 1,
    "status": "unverified",
    "successfulRuns": 0,
    "forkedFrom": null
  }
]
```

## Generated input values
### backend-regression-testing

```text
test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v
```

### backend-workflow-replay

```text
test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v
report-command=cat ~/.produck/workflows/produck-backend-regression-testing/reports/REGRESSION_VARIANT_ID.md && test -x ../env/bin/python
preflight-command=curl -fsS http://127.0.0.1:18739/health && ../env/bin/python -c "import psycopg,fastapi,httpx,unittest; l=unittest.TestLoader(); print(l.discover('tests').countTestCases()); assert not l.errors" && produck check REGRESSION_VARIANT_ID --input 'test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v' --before
verification-command=produck check REGRESSION_VARIANT_ID --input 'test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v' --phase phase-1; produck check REGRESSION_VARIANT_ID --input 'test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v' --done; produck journeys
```

### saved-workflow-verification

```text
test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v
workflow-inspection-command=cat ~/.produck/workflows/produck-backend-regression-testing/reports/REGRESSION_VARIANT_ID.md; cat requirements-test.txt; grep PROOFLINE_TEST_URL tests/test_api_integration.py; grep 'def test_' tests/test_evidence_check.py
test-environment-command=../env/bin/python -c 'import psycopg,fastapi,httpx,uvicorn'
before-check-command=curl -fsS http://127.0.0.1:18739/health && ../env/bin/python -c "import psycopg,fastapi,httpx,unittest; l=unittest.TestLoader(); print(l.discover('tests').countTestCases()); assert not l.errors" && produck check REGRESSION_VARIANT_ID --input 'test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v' --before
phase-check-command=grep test_evidence_check ../suite.log; produck check REGRESSION_VARIANT_ID --input 'test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v' --phase phase-1
completion-check-command=produck check REGRESSION_VARIANT_ID --input 'test-command=PROOFLINE_TEST_URL=http://127.0.0.1:18739 ../env/bin/python -m unittest discover -s tests -v' --done
```

## Matched harness details
Codex CLI 0.180.0, ephemeral read-only mode, user config ignored, low reasoning effort requested, default model selection. Each arm used the same fixed local test tools. Replay also exposed a tool to read the plan and issue its three checks. The following strings are the shared task and replay-only addition, respectively.

```text
Use only the local MCP tools. Check health, run the backend suite exactly once, report count, failures, exit and outcomes for short facts, standalone markdown navigation, FAQ headings and exact versions in under 65 words. No other actions.
```


```text
r'):prompt+=' First read the generated Produck plan via replay(plan). Follow it with health, replay(before), suite, replay(phase), replay(done) in order. Assess ASK manually from observed evidence, exit 2 means judgment. Include check disposition.
```

## Sanitized doctor output

```text
PASS daemon and token: ok
WARN historical task errors: 1 task, Codex exited with code 1 [diagnostic detail omitted]
PASS background service: ok
PASS SQLite migrations: ok
PASS history: 0 sessions to map, 3 mapped, 0 unreadable; 0 journeys being saved, 0 saved, 0 not saved
PASS personal hierarchy: 0 journeys to place, 0 journeys of a harness that is not installed
PASS journey index: ok
PASS hosted judge and install key: ok
PASS Codex: plugin installed and enabled: ok
PASS Codex: hooks trusted by Codex: ok
PASS Codex: plugin MCP server: ok
PASS Codex: skills directory writable: ok
PASS Codex: headless: ok
PASS plugin updates: on, checked 2027-01-01T06:34:14.985Z
PASS PII model: ok
PASS trace upload: ok
PASS climb pop-up: ok
PASS dashboard link: linked
```

