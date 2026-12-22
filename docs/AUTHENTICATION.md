# Authentication monitoring | 2026-12-22

The normal authentication target is authentication-normal:3100 on the internal auth03_scrape network. The workload owns that network and auth03_auth_logs. Prometheus receives only the new dedicated read-only auth_metrics credential. Alloy reads /logs/auth/service.jsonl as a file without Docker socket access. Keep the existing metrics and lab_metrics secrets separate.

Provision the authentication project's local secrets and start it with compose.atlas.yaml first. For a new monitoring checkout run the normal setup and securely provide the matching 64-hex token at .secrets/auth_metrics before startup. Example for a trusted local operator with the two checkouts side by side

```powershell
if (Test-Path .secrets/auth_metrics) { throw 'Reconcile existing token separately' }
Copy-Item -LiteralPath ../authentication-service/secrets/local/metrics -Destination .secrets/auth_metrics
docker compose -f docker-compose.yml -f compose.both.yaml config -q
```

Changes to an existing stack require owner approval. Preserve the existing Grafana, Loki and URL resources. Back up Compose, Prometheus, Alloy and provisioned dashboard files before changing anything. Validate configuration and perform the approved targeted recreation only. Run node scripts/verify-auth.mjs from this repository after at least two scrapes. It checks both normal targets, both datasource health endpoints, recent structured logs, dashboard provisioning and all authentication query results through the loopback Grafana API. The verifier reads the local Grafana admin file and does not print credentials or log payloads. If verification fails, restore backed-up configuration, recreate only Prometheus and Alloy and recheck URL availability. Do not remove volumes.

The Authentication Operations dashboard uses fixed normal service selectors. Empty series are expected until relevant real activity occurs. Session changes count committed operations, not affected rows or active sessions. No placeholder or synthetic metrics are provisioned. Use the dashboard's own time range when evaluating sparse outcomes.

The first attempt recorded both targets UP but failed the event-field check on framework startup messages. Configuration was rolled back. A corrected retry after fixing API startup logging passed. The original configuration backup is private in .state/auth03-before. The 19 panels and 24 expressions were checked by API. No Grafana restart or URL service change. Proposed additive version v1.1.0, pending owner review.

## Historical combined-only assessment, superseded by optional modes below | 2026-12-22

The live setup already has the credential and mounts. Do not rerun setup or replace credentials on an existing installation. A monitoring-only new checkout also needs an internal Docker network auth03_scrape, a dedicated empty external volume auth03_auth_logs and a separate random 32-byte hex .secrets/auth_metrics file. CI demonstrates this isolated setup. Empty targets will be DOWN. Reconcile ownership and replace placeholder configuration under operator approval before attaching a real service.

The original standalone setup did not require these inputs. Preserve backward compatibility or make the integration opt-in before treating the change as a v1.1.0 minor release. A deliberate break to the supported installation interface calls for a major change. No version or tag changed.

On resume the existing collectors passed both target and datasource checks, structured-log verification and 24 dashboard expressions. No shared recreation was needed. Data density varies with the query window. The local dashboard is [Authentication Operations](http://127.0.0.1:3002/d/authentication-operations/authentication-operations).

## Supported startup modes

Use the same flags on every operation including upgrades and shutdown. For the current combined obs05 installation always specify the combined pair. Running default up against that installation would detach Authentication. Never switch a running stack without a reviewed rollback plan.

| Mode | Compose flags | Inputs in addition to Grafana |
|---|---|---|
| Default v1 URL and lab | no flags | Original metrics, lab_metrics, URL log volume and target files |
| Combined | -f docker-compose.yml -f compose.both.yaml | Original inputs plus auth_metrics, auth03_scrape and auth03_auth_logs |
| Authentication alone | -f docker-compose.yml -f compose.both.yaml -f compose.auth-only.yaml | Only auth_metrics, auth03_scrape and auth03_auth_logs |

Authentication alone uses Compose 2.24.4+ merge overrides. Provision .secrets/grafana and .secrets/auth_metrics only in that mode. The setup helper may also create two unused URL tokens. Run docker compose with the chosen flags followed by config -q and then up -d --wait on a fresh installation. Only combined mode uses scripts/verify-auth.mjs. Alloy ignores unmatched file globs. Unused dashboards can be empty.

Run node scripts/check-modes.mjs to render each model and verify mounts, credentials and networks plus offline Prometheus and Alloy syntax. The three models passed locally without attaching to collector networks. No new stack was started. Retain the v1.1.0 proposal subject to hosted checks.
