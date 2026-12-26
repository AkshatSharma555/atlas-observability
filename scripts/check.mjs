import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const d=JSON.parse(readFileSync('grafana/dashboards/operations.json','utf8'));
assert.equal(d.uid,'atlas-operations');
assert.equal(d.panels.length,14);
const queries=d.panels.flatMap(p=>p.targets.map(t=>t.expr));
assert.equal(queries.length,23);
for(const q of queries) {
  assert.ok(q.includes('$service') && q.includes('$environment'));
}
assert.deepEqual(new Set(d.templating.list.map(v=>v.name)),new Set(['service','environment']));
console.log('Dashboard structure and selectors OK');

// Deployment assertions moved with the shared stack from the URL service.
const read=path=>readFileSync(path,'utf8');
const compose=read('docker-compose.yml');
assert.doesNotMatch(compose,/docker\.sock|privileged:|:latest/);
assert.equal(compose.match(/127\.0\.0\.1:\$\{/g)?.length,2);
assert.match(compose,/url_logs:\/logs\/url:ro/);
assert.match(compose,/lab_logs:\/logs\/lab:ro/);
const prom=read('prometheus/prometheus.yml');
assert.ok(prom.includes('credentials_file: /run/secrets/metrics'));
assert.ok(prom.includes('credentials_file: /run/secrets/lab_metrics'));
assert.ok(prom.includes('scrape_interval: 15s'));
assert.deepEqual(d.templating.list.map(v=>v.name),['environment','service']);
const alloy=read('alloy/config.alloy');
assert.doesNotMatch(alloy,/requestId/);
assert.ok(alloy.includes('/logs/url/service.jsonl'));
assert.ok(alloy.includes('/logs/lab/service.jsonl'));

const auth = JSON.parse(read('grafana/dashboards/authentication.json'))
assert.equal(auth.uid,'authentication-operations')
assert.equal(auth.panels.length,19)
assert.equal(auth.panels.flatMap(panel=>panel.targets).length,24)
for(const panel of auth.panels) for(const query of panel.targets){
  assert.ok(query.expr.includes('service="authentication-service"'))
  assert.ok(['atlas-prom','atlas-loki'].includes(query.datasource.uid))
}
assert.ok(prom.includes('credentials_file: /run/secrets/auth_metrics'))
assert.ok(alloy.includes('/logs/auth/service.jsonl'))

const notification=JSON.parse(read('notification/operations.json'))
assert.deepEqual(notification, JSON.parse(read('grafana/dashboards/notification.json')))
assert.equal(notification.uid,'notification-operations')
assert.equal(notification.panels.length,26)
for(const panel of notification.panels) for(const target of panel.targets){
  assert.ok(['atlas-prom','atlas-loki'].includes(target.datasource.uid))
  assert.match(target.expr,/notify_|notification-service|job="notification"/)
}
