$ErrorActionPreference = 'Stop'
$env:PSModulePath = Join-Path $PSHOME 'Modules'
$secret = Read-Host 'DeepSeek API key (hidden)' -AsSecureString
if ($secret.Length -lt 16) { throw 'Invalid key length' }
$encrypted = ConvertFrom-SecureString -SecureString $secret
$secret.Dispose()
[IO.Directory]::CreateDirectory('.local') | Out-Null
[IO.File]::WriteAllText('.local/deepseek.dpapi', $encrypted)
Write-Host 'Saved for the current Windows account.'
