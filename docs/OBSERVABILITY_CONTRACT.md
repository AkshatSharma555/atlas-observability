# Atlas telemetry contract | Batch 05

One local Compose project serves multiple workloads. Normal and lab are separate telemetry environments independent of Node runtime mode. It provides no production assurance.

```text
Loopback client → URL API → PostgreSQL (authoritative) + Redis (admission, mirror)
                      │
                      ├── authenticated /metrics ← Prometheus ← Grafana
                      └── Pino JSON file → Alloy → Loki ← Grafana
Future Atlas reader ─────────────────────→ Prometheus + Loki query APIs
```

## Metrics

The Fastify metrics plugin owns the only exposition endpoint and its default runtime collectors. Plugin route collectors are disabled. Application hooks and dependency wrappers use the same registry. Prometheus adds job=atlas-services, service=url-shortener-service, environment=normal and instance=shortener-1. The separate job atlas-lab uses environment=lab and instance=shortener-lab. Keep one scrape job per bearer credential when adding services.

| Export | Type and labels | Interpretation |
|---|---|---|
| http_requests_total | counter, method, route, status_code | Completed requests, including probes and scrapes. Use templated URL routes for product traffic. Filter 4xx/5xx and 429 for errors and rejections. |
| http_request_duration_seconds | histogram, same labels | Fastify elapsed time at response completion. |
| http_active_requests | gauge | In flight, includes the current scrape. Released on close or completion. |
| dependency_operation_duration_seconds | histogram, dependency, operation, outcome | Logical duration and count. PostgreSQL create, read, list, update, delete, click, probe. Redis admission, mirror_read, mirror_set, mirror_delete, probe. Outcomes success, error, timeout. A denied 429 is a successful limiter decision. ORM conflicts may count as failed operations. |
| redis_mirror_reads_total | counter, result | hit, miss or error. Hit means a value existed, even if stale. PostgreSQL is still consulted. |
| dependency_ready | gauge, dependency | 1 or 0 from latest connection or readiness check. Check target freshness too. |
| redis_connected | gauge | Driver ready state at scrape. |
| process_cpu_seconds_total, process_cpu_user_seconds_total, process_cpu_system_seconds_total | counters | Process CPU seconds. Rate gives cores. |
| process_resident_memory_bytes, nodejs_heap_size_used_bytes, nodejs_heap_size_total_bytes | gauges | Process RSS and V8 heap bytes. |
| nodejs_eventloop_lag_seconds and lag_min, lag_max, lag_mean, lag_stddev, lag_p50, lag_p90, lag_p99 variants ending in _seconds | gauges | Process event-loop lag. Runtime also exports nodejs_eventloop_utilization_summary and nodejs_eventloop_utilization_histogram. |

Histogram families export _count, _sum and _bucket with le. Application bounds in seconds are 0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10 and +Inf. Derive operation counts from _count. Timeout classification uses known driver codes and timeout messages. Counts are logical attempts, not server-side statements. Unknown routes collapse to unmatched, docs paths to /docs. No raw path, query, code, user, request ID or credentials in metric labels.

## Structured events

Pino emits JSON with UTC ISO timestamp, numeric level (30 info, 40 warning, 50 error), service, environment, instance, version and event. Applicable fields are requestId, method, route, statusCode, durationMs, dependency, operation, ready and errorCode. Generated IDs are returned in x-request-id. No inbound forwarding or distributed tracing. Request IDs are parsed at query time and never index labels.

Events include startup, startup_failed, shutdown_started, shutdown_complete, dependency_state, dependency_failure and request_completed. Completion captures operation and status including AUTH_FAILED, INVALID_REQUEST and RATE_LIMITED. Dependency diagnostics suppress raw exceptions. Correlate by requestId plus service and time. Missing fields remain absent.

Only allowlisted event fields go to the service log. The optional SERVICE_LOG_FILE sink is asynchronous, capped at 512 queued writes with one rotated backup at 8 MiB. Write failures or saturation can lose log records. Alloy reads the current file from a dedicated read-only volume and stores positions separately. An extended collector outage can lose rotated data. Loki retention is 72 hours plus asynchronous deletion. Prometheus retention is three days or 512 MB of blocks, whichever is reached first. Monitor disk separately.

## Interpretation

Evaluate up, probe freshness and sample counts before inferring health. Missing or stale series, counter resets, insufficient samples for rate, absent logs and NaN quantiles mean incomplete evidence. From observed dependency traffic, dashboard failure panels can display zero if no failed operations exist. Missing traffic stays empty. Process statistics do not measure container totals. See the [runbook](../README.md).
