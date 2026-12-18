param([ValidateSet("init","sign","github")][string]$Action = "sign")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$homeDir = Join-Path $env:LOCALAPPDATA "AppTyporaSigning"
$file = Join-Path $homeDir "release.dpapi"
$pub = Join-Path $root "src/main/update-key.json"
Push-Location $root
try {
  if ($Action -eq "init") {
    if ((Test-Path $file) -or (Test-Path $pub)) { throw "Refusing to replace an existing signing key" }
    New-Item -ItemType Directory -Force $homeDir | Out-Null
    $key = node -e "const {privateKey,publicKey}=require('node:crypto').generateKeyPairSync('rsa',{modulusLength:3072});require('fs').writeFileSync('src/main/update-key.json',JSON.stringify(publicKey.export({format:'jwk'}),null,2)+'\n',{flag:'wx'});process.stdout.write(privateKey.export({type:'pkcs8',format:'der'}).toString('base64'))"
    if ($LASTEXITCODE -ne 0 -or !$key) { throw "Key generation failed" }
    $key | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $file -Encoding ascii
    Write-Output "Public key generated. Private key protected by Windows DPAPI outside repository."
    return
  }
  $secure = Get-Content -LiteralPath $file | ConvertTo-SecureString
  $key = [System.Net.NetworkCredential]::new("",$secure).Password
  if ($Action -eq "github") {
    $key | gh secret set APP_TYPORA_SIGNING_KEY --repo coco2023/app-typora
  } else {
    $env:APP_TYPORA_SIGNING_KEY = $key
    node scripts/sign.mjs
  }
  if ($LASTEXITCODE -ne 0) { throw "Signing or secret configuration failed" }
} finally {
  $key = $null
  Remove-Item Env:APP_TYPORA_SIGNING_KEY -ErrorAction SilentlyContinue
  Pop-Location
}
