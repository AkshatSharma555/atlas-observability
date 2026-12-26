import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, existsSync, statSync, renameSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const project = process.env.NOTIFY_PROJECT ?? 'notify03'
if (!/^notify03[a-z0-9-]*$/.test(project)) throw Error('Unexpected project')
const dir = process.env.NOTIFY_LOG_PATH ?? './.state/notification'
mkdirSync(dir,{recursive:true})
const docker = (...args) => execFileSync('docker',args,{encoding:'utf8',stdio:'pipe',maxBuffer:8*1024*1024})
const fields = ['timestamp','service','environment','instance','version','role','level','event','requestId',
  'operation','statusCode','durationMs','errorCode','dependency','ready','state']
let since = process.argv.includes('--snapshot') ? '25m' : new Date().toISOString()
do {
  const until = new Date().toISOString()
  const ids = docker('ps','--filter','label=com.docker.compose.project='+project,
    '--format','{{.ID}} {{.Label "com.docker.compose.service"}}').trim().split('\n')
  for (const line of ids) {
    const [id,role] = line.trim().split(' ')
    if (!['api','dispatcher','worker'].includes(role)) continue
    const path = dir+'/'+role+'-'+id+'.jsonl'
    if (existsSync(path) && statSync(path).size > 8388608) renameSync(path,path+'.old')
    const source = docker('logs','--since',since,'--until',until,id)
    for (const raw of source.split('\n')) {
      let row
      try { row = JSON.parse(raw) } catch { continue }
      if (row.service !== 'notification-service' || row.role !== role || !row.timestamp ||
          !/^[a-z_]{1,50}$/.test(row.event)) continue
      const record = Object.fromEntries(fields.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))
      const text = JSON.stringify(record)
      if (!/Bearer |@|https?:|[a-zA-Z0-9_-]{43}/i.test(text)) appendFileSync(path,text+'\n')
    }
  }
  since = until
  if (process.argv.includes('--snapshot')) break
  await sleep(5000)
} while(true)
