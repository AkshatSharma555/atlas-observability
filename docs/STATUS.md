# Batch 05 verification | 2026-12-21

Independent obs05 deployment on Docker Desktop. Fresh persistent monitoring volumes, scoped read-only normal and lab logs and separate internal scrape networks. No host socket or privileged collectors. Normal and lab targets observed UP together. Inactive lab target goes DOWN by design.

Passed docker compose config -q, promtool check config /etc/prometheus/prometheus.yml, Loki -config.file=/etc/loki/atlas.yaml -verify-config=true, alloy validate /etc/alloy/config.alloy and node scripts/check.mjs. The original static file source missed a late-created lab log. Three-second discovery recovered 50 lines in a separate replay. Subsequent experiments captured live logs.

Grafana API returned atlas-operations with 14 panels. All 23 expressions populated through Grafana proxies for lab over a 30-minute window after synthetic traffic. Normal initially had 19 populated and four empty error queries with no API failures. No separate browser rendering check. No container resource metrics or alert rules. The previous atlas04 stack remains separate.

Explore examples

```text
up{job="atlas-services",environment="normal"}
sum by(status_code)(rate(http_requests_total{environment="lab"}[2m]))
{environment="lab",service="url-shortener-service"} | json | statusCode >= 500
{environment="lab"} | json | event="dependency_failure"
{environment="normal"} | json | requestId="replace-me"
```

Use /api/v1/query_range on http://prometheus:9090 and /loki/api/v1/query_range on http://loki:3100 from the internal monitoring network. Prometheus accepts epoch seconds and Loki accepts epoch nanoseconds. Keep UTC windows, monitor missing samples and limit results. Preserve the shared monitoring network boundary for any future read-only consumer.
