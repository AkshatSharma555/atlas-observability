import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {basename,resolve} from 'node:path'

const docker = (...args) => execFileSync('docker',args,{encoding:'utf8'})
const files = ['docker-compose.yml','compose.both.yaml','compose.auth-only.yaml']
for(const [index,config] of ['url.yml','prometheus.yml','auth.yml','all.yml','notification.yml'].entries()){
  const args = (index===4?[files[0],'compose.notification.yaml']:index===3?[...files.slice(0,2),'compose.all.yaml']:files.slice(0,index+1)).flatMap(file=>['-f',file])
  const model = JSON.parse(docker('compose',...args,'config','--format','json'))
  const {prometheus:p,alloy:a} = model.services
  const auth = index!==0 && index!==4, url = index!==2 && index!==4, notify=index>=3
  const required = [...(notify?['notify_metrics']:[]),...(auth?['auth_metrics']:[]),...(url?['metrics','lab_metrics']:[])]
  assert.deepEqual(Object.keys(model.secrets).sort(),[...required,'grafana'].sort())
  assert.deepEqual(p.secrets.map(x=>x.source).sort(),required.sort())
  for(const [name,active] of [['notification',notify],['authentication',auth],['normal',url],['lab',url]]){
    assert.equal(name in p.networks,active)
    assert.equal(name in model.networks,active)
  }
  for(const [name,target,active] of [['authentication_logs','auth',auth],['url_logs','url',url],['lab_logs','lab',url]]){
    assert.equal(name in model.volumes,active)
    assert.equal(a.volumes.some(v=>v.source===name && v.target==='/logs/'+target && v.read_only),active)
  }
  const path=p.volumes.find(v=>v.target==='/etc/prometheus/prometheus.yml').source
  assert.equal(basename(path),config)
  const text=readFileSync(path,'utf8')
  assert.deepEqual([...text.matchAll(/credentials_file: \/run\/secrets\/(\w+)/g)].map(m=>m[1]).sort(),required)
  assert.equal(text.includes('authentication-normal'),auth)
  assert.equal(text.includes('normal.yml'),url)
  const run=['run','--rm','--network','none','--cap-drop','ALL']
  docker(...run,'--entrypoint','/bin/promtool','-v',resolve('prometheus')+':/etc/prometheus:ro',
    ...required.flatMap(k=>['-v',resolve('.env.example')+':/run/secrets/'+k+':ro']),
    p.image,'check','config','/etc/prometheus/'+config)
  if(index===0 || notify) docker(...run,'-v',resolve('alloy')+':/etc/alloy:ro',a.image,'validate','/etc/alloy/'+(index===3?'all.alloy':index===4?'notification.alloy':'config.alloy'))
  console.log(config,'model, mounts, secrets and collector syntax passed')
}
