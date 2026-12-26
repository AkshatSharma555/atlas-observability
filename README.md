# Atlas Observability

For optional Notification-only monitoring or combined collection with the two existing services, follow [Notification Operations](docs/NOTIFICATION.md). The default configuration does not require a Notification token.

One self-hosted monitoring installation for independent HTTP services. No application code, host agents, Docker socket, business database or fault controller required.

```text
normal /metrics <- atlas05_normal     <- Prometheus -> TSDB
lab /metrics    <- atlas05_lab_scrape <- Prometheus
scoped JSONL volumes -> Alloy -> Loki
Grafana -> Prometheus + Loki
```

## Fresh installation

Use Linux containers in Docker Desktop with Compose v2 or later and PowerShell 7.4+. Use ports 19091 and 3002 or set PROM_PORT and GRAFANA_PORT. Check existing project and volume ownership first. Run setup once. Preserve .secrets with persistent storage. Default startup retains URL Shortener and lab monitoring. Select the [appropriate file set](docs/AUTHENTICATION.md) on every Compose invocation for opt-in modes.

```powershell
pwsh -File scripts/setup.ps1 -TokenPath ../url-shortener-service/.service-secrets/metrics
# Default URL mode only.
docker compose --env-file .env.example -p obs05 config -q
docker compose --env-file .env.example -p obs05 up -d --wait
```

For monitoring-only startup, omit -TokenPath, set URL_LOG_VOLUME to a dedicated empty external volume. Default short05_url_logs is created by the standalone deployment. Match .secrets/metrics to the service token before connecting. Never pair a reused data directory with freshly generated credentials. Grafana admin reads .secrets/grafana on first initialization. Lab scraping has a separate .secrets/lab_metrics.

Open [Grafana](http://127.0.0.1:3002/d/atlas-operations) and [Prometheus targets](http://127.0.0.1:19091/targets). Grafana provisions atlas-prom and atlas-loki from grafana/provisioning and the 14 panels from grafana/dashboards/operations.json. Filter by service and environment. Lab DOWN is expected outside experiments. A blank error panel can mean no matching events. Check up and file discovery before interpreting gaps. Loki is private. Restrict Docker access and loopback clients to trusted operators.

## Attach a service

1. Attach only its HTTP container to atlas05_normal with a unique DNS alias. For the [URL Shortener](https://github.com/AkshatSharma555/url-shortener-service) use its compose.monitoring.yml override after starting this stack. Do not attach business stores.
2. Copy the pattern in prometheus/targets/normal.yml. Add a separate job, secret file and file_sd entry in prometheus/prometheus.yml for each different bearer boundary. Use stable service, environment and instance values matching the JSON logs. Keep the lab network and credential separate.
3. Mount only its dedicated log volume read-only on Alloy. Add a path to alloy/config.alloy with matching labels. Emit redacted UTC JSON lines before collection. The collector forwards original JSON, so never send secrets. Persistent positions track readers. Check [metric and log conventions](docs/OBSERVABILITY_CONTRACT.md).
4. Validate with the commands in .github/workflows/check.yml and recreate affected collectors after config changes. Verify authenticated up, request counts and recent log lines in Explore. Grafana variables discover atlas- jobs. No new installation is needed.

TSDB retention is three days or 512 MB, whichever is reached first. Loki retains 72h with delayed deletion. Monitor disk capacity for Loki, positions and Grafana. cAdvisor remains deferred. Only process metrics are available. Use docker compose -p obs05 stop for a reversible pause. Disconnect consumers before network removal. Never delete volumes to resolve a startup error.

## Authentication integration

See [Authentication Operations](docs/AUTHENTICATION.md) before deploying this branch. Only the opt-in modes require a dedicated Authentication network, log volume and bearer credential.
