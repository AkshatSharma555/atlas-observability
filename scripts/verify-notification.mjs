import { readFileSync } from 'node:fs'
const port = Number(process.env.GRAFANA_PORT ?? 3002)
const base = 'http://127.0.0.1:'+port+'/api'
const auth = Buffer.from('admin:'+readFileSync(process.env.NOTIFY_GRAFANA_PATH ?? '.secrets/grafana','utf8').trim()).toString('base64')
async function query(path) {
  const response = await fetch(base+path,{headers:{authorization:'Basic '+auth},redirect:'error',signal:AbortSignal.timeout(7000)})
  if(!response.ok) throw Error('Grafana API '+response.status)
  return response.json()
}
async function verify() {
  const dashboard=(await query('/dashboards/uid/notification-operations')).dashboard
  const prom = async expr => (await query('/datasources/proxy/uid/atlas-prom/api/v1/query?'+new URLSearchParams({query:expr}))).data.result
  const logs = async expr => (await query('/datasources/proxy/uid/atlas-loki/loki/api/v1/query_range?'+new URLSearchParams({query:expr,limit:'500',since:'30m'}))).data.result
  const up=await prom('up{job="notification"}')
  const ready=await prom('notify_ready')
  if(up.length < 3 || !up.every(r=>r.value[1]==='1') || ready.length!==2*up.length ||
     !ready.every(r=>r.value[1]==='1')) throw Error('Target readiness '+up.length+' probes '+ready.length)
  const lines=(await logs('{service="notification-service"}')).flatMap(s=>s.values.map(v=>v[1]))
  const roles = new Set()
  for (const line of lines) {
    const r=JSON.parse(line)
    if (!r.event || !r.timestamp || !r.instance || /Bearer |@|https?:/i.test(line)) throw Error('Log contract')
    roles.add(r.role)
  }
  if (roles.size!==3) throw Error('Missing log roles '+roles.size)
  let populated=0
  for(const panel of dashboard.panels) {
    const target=panel.targets[0]
    const rows=await (target.datasource.uid==='atlas-prom'?prom(target.expr):logs(target.expr))
    if(rows.some(r=>r.values?.length || Number.isFinite(Number(r.value?.[1])))) populated++
  }
  console.log({up:up.length,ready:ready.length,lines:lines.length,roles:roles.size,queries:dashboard.panels.length,populated})
}
verify().catch(e=>{console.error(e.message);process.exitCode=1})
