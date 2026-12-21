param([string]$TokenPath)
$ErrorActionPreference='Stop'
$dir=Join-Path $PSScriptRoot '../.secrets'
if(Test-Path $dir){throw 'Retain existing credentials'}
New-Item -ItemType Directory $dir | Out-Null
foreach($f in 'grafana','lab_metrics','metrics'){
  $value=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
  if ($f -eq 'metrics' -and $TokenPath){$value=(Get-Content -Raw -LiteralPath $TokenPath).Trim()}
  Set-Content -LiteralPath "$dir/$f" -Value $value -NoNewline -Encoding utf8NoBOM
}
