import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
export {generate} from '../src/generate.js'
export function readKey(){
  if(process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY.trim()
  if(process.platform!=='win32'||!existsSync('.local/deepseek.dpapi'))return ''
  const command = "$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString ([IO.File]::ReadAllText('.local/deepseek.dpapi')); [Console]::Write([Net.NetworkCredential]::new('', $s).Password)"
  const home=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0')
  const env={...process.env}
  for(const key of Object.keys(env))if(key.toLowerCase()==='psmodulepath')delete env[key]
  env.PSModulePath=join(home,'Modules')
  const proc=spawnSync(join(home,'powershell.exe'),['-NoProfile','-NonInteractive','-Command',command],{env,encoding:'utf8',windowsHide:true,timeout:8000})
  return proc.status===0?proc.stdout.trim():''
}
