import { readFileSync } from 'node:fs'
const base = 'http://127.0.0.1:3002/api'
const auth = Buffer.from('admin:'+readFileSync('.secrets/grafana','utf8').trim()).toString('base64')
async function query(path) {
  const response = await fetch(base+path,{headers:{authorization:'Basic '+auth},redirect:'error',signal:AbortSignal.timeout(7000)})
  if(!response.ok) throw Error('Grafana API '+response.status)
  return response.json()
}
const prom = async expr => (await query('/datasources/proxy/uid/atlas-prom/api/v1/query?'+new URLSearchParams({query:expr}))).data.result
const logs = async expr => (await query('/datasources/proxy/uid/atlas-loki/loki/api/v1/query_range?'+new URLSearchParams({query:expr,limit:'200',since:'2m'}))).data.result
async function verify() {
  for (const uid of ['atlas-prom','atlas-loki']) {
    if ((await query('/datasources/uid/'+uid+'/health')).status !== 'OK') throw Error('datasource '+uid)
  }
  const counts = {}
  for (const service of ['url-shortener-service','authentication-service']) {
    const selector = '{environment="normal",service="'+service+'"}'
    const up = await prom('up'+selector)
    if(up.length !== 1 || up[0].value[1] !== '1') throw Error('target '+service)
    const lines = (await logs(selector)).flatMap(stream=>stream.values.map(v=>v[1]))
    if (!lines.length) throw Error('no logs '+service)
    if (service === 'authentication-service') {
      const token=readFileSync('.secrets/auth_metrics','utf8').trim()
      for(const line of lines) {
        const row=JSON.parse(line)
        if(row.service!==service || !row.event || !row.timestamp || line.includes(token) ||
            /Bearer |@|"password"|"authorization"|"refreshToken"|"cookie"|private key|eyJ[\w-]+\./i.test(line)) throw Error('log fields')
      }
    }
    counts[service]=lines.length
  }
  if ((await query('/dashboards/uid/atlas-operations')).dashboard.panels.length!==14) throw Error('old dashboard')
  const dashboard=(await query('/dashboards/uid/authentication-operations')).dashboard
  const targets=dashboard.panels.flatMap(p=>p.targets)
  if(dashboard.panels.length!==19) throw Error('panel count')
  let populated=0
  const absent=[]
  for (const target of targets) {
    const data=await (target.datasource.uid==='atlas-prom'?prom(target.expr):logs(target.expr))
    if (data.some(x=>x.values?.length || Number.isFinite(Number(x.value?.[1])))) populated++
    else absent.push(target.expr.split('(')[0].slice(0,30))
  }
  if(populated<4) throw Error('waiting for samples')
  console.log('Both targets UP, Grafana datasources healthy, Loki line counts',counts,
    'panels',dashboard.panels.length,'valid queries',targets.length,'populated',populated,'empty',absent.length)
}
for(let i=0;i<20;i++) {
  try { await verify(); break }
  catch(error) {
    if(i===19) throw Error('Shared verification failed')
    if(i%4===0)console.log('Awaiting verification',error.message.slice(0,70))
    await new Promise(resolve=>setTimeout(resolve,5000))
  }
}
