# Carta audit worksheet (CARTA-AW-1)

Record full commit, tree state, date, auditor, purpose, baseline, toolchain, runner, and fixture/policy versions.

For each row, record verdict, exact evidence, and corrective action. Use PASS, FAIL, NOT VERIFIED, or allowed N/A. Account for each framework gate and advisory row.

| Requirement | Pass criterion |
|---|---|
| CAR-FS-CMP-01 | Every claimed standard task has a complete public path; no mandatory undocumented internal import/workaround. |
| CAR-FS-CMP-02 | Ownership and extension boundaries are stated for material standard/app-level concerns; no major framework-owned responsibility is undocumented. |
| CAR-FS-COR-01 | All required tests pass; method/path/status/envelope/not-found/pipeline/server-owned state behavior matches documentation. |
| CAR-FS-COR-02 | No material type/runtime/schema contradiction in sampled public contracts. |
| CAR-FS-COR-03 | All framework sources satisfy the public `Source` contract; custom-source obligations are testable/documented. |
| CAR-FS-COR-04 | Behavior and ordering match Loom documentation and no contradictory execution path exists. |
| CAR-FS-APP-01 | One canonical path exists per standard responsibility, or parallel paths have distinct documented purposes. |
| CAR-FS-APP-02 | Escape hatches are explicit; transferred responsibilities and retained guarantees are documented/testable. |
| CAR-PE-TIM-01 | Observed metrics meet ratified Sprindle latency budgets. |
| CAR-PE-TIM-02 | Query counts match documented contract and no framework N+1 regression is observed. |
| CAR-PE-TIM-03 | Observed metrics meet ratified Loom browser budgets. |
| CAR-PE-RES-01 | Peak memory meets BUD-TSC-* budgets. |
| CAR-PE-RES-02 | Elapsed times meet ratified budgets. |
| CAR-PE-RES-03 | No unbounded framework-controlled resource growth; result meets BUD-HEAP. |
| CAR-PE-CAP-01 | All required large fixtures stay inside relevant functional/performance budgets. |
| CAR-CO-COE-01 | No undocumented material interference with unrelated consumer UI/global state. |
| CAR-CO-COE-02 | Supported consumer installs without incompatible/duplicate runtime assumptions. |
| CAR-CO-INT-01 | 100% required cells PASS. |
| CAR-CO-INT-02 | Supported implementations interoperate; missing contract fails clearly. |
| CAR-CO-INT-03 | No material method/path/body/response divergence. |
| CAR-IC-REC-01 | Core purpose, standard capabilities and non-goals are recognizable without source archaeology. |
| CAR-IC-LEA-01 | Task completes without internal imports or undocumented required steps. |
| CAR-IC-OPE-01 | 100% required cases pass; no keyboard trap/focus-loss regression. |
| CAR-IC-OPE-02 | Each applicable state is deterministic, usable, and owned by the documented layer. |
| CAR-IC-ERR-01 | Invalid actions are prevented or clearly rejected; server remains authoritative; no silent corruption. |
| CAR-IC-ENG-01 | No material consistency defect; aesthetic preference alone is not a failure. |
| CAR-IC-INC-01 | No unresolved blocking selected WCAG A/AA failure in Loom-owned behavior; required manual cases pass. |
| CAR-IC-INC-02 | All material framework-owned strings are centralized/overrideable; no required fork for localization. |
| CAR-IC-AST-01 | All applicable relationships are visible and programmatically exposed. |
| CAR-IC-SELF-01 | Messages identify the failed contract/context sufficiently for correction while external server errors remain privacy-safe. |
| CAR-RE-FLT-01 | No nondeterministic public-contract failure and all required tests pass. |
| CAR-RE-FLT-02 | Externally observable behavior agrees except documented implementation-specific differences. |
| CAR-RE-FT-01 | Documented failure state returned; framework state remains coherent. |
| CAR-RE-FT-02 | Failure follows documented propagation/cleanup path; no stale/corrupt framework state. |
| CAR-RE-REC-01 | Transaction rolls back where promised; custom persistence responsibility is clearly transferred/documented. |
| CAR-RE-REC-02 | Component/query/form returns to a safe usable state without full-page corruption. |
| CAR-SE-CONF-01 | Sentinel/internal detail absent from response; contract returns generic internal error. |
| CAR-SE-CONF-02 | No prohibited sensitive values emitted by default framework logging. |
| CAR-SE-CONF-03 | 0 successful bypasses. |
| CAR-SE-INT-01 | Server precedence and transaction semantics match contract. |
| CAR-SE-INT-02 | Invalid shapes are rejected/explicitly transformed according to contract; no silent material reinterpretation. |
| CAR-SE-ACC-01 | Request can be correlated and consumer can attach identity-aware audit data without framework patching. |
| CAR-SE-AUT-01 | Only configured resolver/context establishes identity; missing identity fails predictably. |
| CAR-SE-RES-01 | No unexcepted policy-blocking findings and no expired exception. |
| CAR-SE-RES-02 | Controls are installable at correct boundary and responsibilities are explicit. |
| CAR-SE-RES-03 | Lost/retained guarantees are explicit; no escape hatch is falsely presented as preserving protections it bypasses. |
| CAR-SE-RES-04 | Install is reproducible; no avoidable secret exposure/untrusted privileged execution; exceptions documented. |
| CAR-MA-MOD-01 | 0 disallowed app/domain dependencies in framework packages. |
| CAR-MA-MOD-02 | Responsibilities communicate through explicit interfaces; no material cross-layer entanglement. |
| CAR-MA-MOD-03 | 0 disallowed cycles affecting public responsibility boundaries. |
| CAR-MA-REU-01 | No mandatory project-specific core behavior. |
| CAR-MA-REU-02 | Extension works without copying app internals and its obligations are documented. |
| CAR-MA-ANA-01 | Failure identifies framework concept/context and, where feasible, fails early. |
| CAR-MA-ANA-02 | No known material public-doc/source contradiction; audit trail links contract changes to docs/tests. |
| CAR-MA-ANA-03 | 0 unexcepted required errors; suppressions are justified/time-bounded where material. |
| CAR-MA-MODIF-01 | 0 unapproved breaking changes. |
| CAR-MA-MODIF-02 | All intentional breaks follow the documented release policy or an approved exception. |
| CAR-MA-MODIF-03 | No unjustified broad blast radius; finding raised for cross-cutting type/module propagation without contract reason. |
| CAR-MA-TEST-01 | All automatable GATE invariants have reproducible executable evidence; review-only gates have prescribed evidence. |
| CAR-MA-TEST-02 | Required type assertions compile/fail as intended. |
| CAR-MA-TEST-03 | Required suite is reproducible; hidden state/network dependency absent or explicitly controlled. |
| CAR-FL-ADP-01 | Variants are expressible without framework fork and preserve documented guarantees. |
| CAR-FL-ADP-02 | No hard-coded consumer policy contrary to documented boundary. |
| CAR-FL-SCA-01 | Growth remains inside ratified scaling envelope; no new pathological curve. |
| CAR-FL-SCA-02 | Growth remains inside ratified type-system scaling envelope. |
| CAR-FL-INS-01 | All required steps PASS with no undocumented patch/manual dependency. |
| CAR-FL-INS-02 | Declarations are mutually consistent and all required supported cells pass. |
| CAR-FL-REP-01 | No major avoidable lock-in; intentional third-party public dependencies are documented. |

Confirm OUT classifications for deployment uptime, legal non-repudiation, and safety qualification. Reassess any new framework responsibility.

Summarize gate and advisory results. For expert review, record sampled paths, counterevidence, and consumer effects. For exceptions, record requirement, reason, risk, control, owner, expiry, and approval.

State the technical verdict and release decision (Allow, Block, or Allow with approved exception). List failed and unverified checks.
