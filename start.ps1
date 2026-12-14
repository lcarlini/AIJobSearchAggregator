# Atalho "Vagas": atualiza o codigo, reinicia o servidor e abre o navegador.
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$Port = 5088
$Url = "http://localhost:$Port"
$LogDir = Join-Path $Root "data\logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$Log = Join-Path $LogDir "start.log"

function Write-Log([string]$Message) {
  "$(Get-Date -Format s) $Message" | Add-Content -Path $Log
}

Write-Log "Iniciando atalho Vagas"

$pull = & git -C $Root pull --ff-only 2>&1
if ($LASTEXITCODE -eq 0) {
  Write-Log "git pull: $($pull -join ' ')"
} else {
  Write-Log "git pull falhou, mantendo a versao local: $($pull -join ' ')"
}

# Encerra a instancia anterior (se houver) para subir a versao atualizada.
Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

Start-Process -FilePath "powershell.exe" -WindowStyle Minimized -ArgumentList @(
  "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$Root\run.ps1`""
) | Out-Null

$deadline = (Get-Date).AddSeconds(120)
$ready = $false
while ((Get-Date) -lt $deadline -and -not $ready) {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $ar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
    if ($ar.AsyncWaitHandle.WaitOne(800, $false) -and $client.Connected) { $ready = $true }
    $client.Close()
  } catch {}
  if (-not $ready) { Start-Sleep -Milliseconds 500 }
}

if ($ready) {
  Write-Log "Servidor pronto em $Url"
  Start-Process $Url | Out-Null
} else {
  Write-Log "Servidor nao respondeu em 120s"
}
