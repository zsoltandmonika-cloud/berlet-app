# Windows owner-local launcher. No local Node or new AI bridge.
# The token is captured in memory and never printed. SSH host key is verified.
param(
 [string]$HostName = 'ubuntu@158.180.50.56',
 [string]$KeyPath = "$HOME\Downloads\ssh-key-2026-12-20.key"
)
$ErrorActionPreference = 'Stop'
if ($HostName -notmatch '^ubuntu@[a-zA-Z0-9.-]{1,253}$') { throw 'Invalid host' }
if (!(Test-Path -LiteralPath $KeyPath)) { throw 'SSH key missing' }
$existing = New-Object System.Net.Sockets.TcpClient
try { $existing.Connect('127.0.0.1',8792); throw 'Port 8792 is already in use; close the previous SSH tunnel.' } catch [System.Net.Sockets.SocketException] {} finally { $existing.Dispose() }
$ssh = (Get-Command ssh.exe).Source
$arguments = @('-N','-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10','-L','127.0.0.1:8792:127.0.0.1:8792','-i',('"' + $KeyPath + '"'),$HostName)
$tunnel = Start-Process -FilePath $ssh -ArgumentList $arguments -WindowStyle Minimized -PassThru
try {
 $ready = $false
 for ($i=0; $i -lt 30; $i++) {
  if ($tunnel.HasExited) { throw 'SSH tunnel failed' }
  try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8792/' -TimeoutSec 2; if ($r.Content -match 'sho-mc-personal') { $ready=$true; break } } catch {}
  Start-Sleep -Milliseconds 500
 }
 if (!$ready) { throw 'Personal runtime unavailable' }
 $ticket = (& $ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes -i $KeyPath $HostName '/home/ubuntu/.local/node/bin/node /home/ubuntu/.local/share/sho-mc-dynamic-v1/personal-mission-server.mjs --issue-ticket' | Out-String).Trim()
 if ($LASTEXITCODE -ne 0 -or $ticket -notmatch '^[A-Za-z0-9_-]{43}$') { throw 'Ticket issuance failed' }
 Start-Process ('http://127.0.0.1:8792/#ticket=' + $ticket)
 $ticket=$null
 Write-Host 'PERSONAL_MISSION_CONTROL=OPEN · keep this SSH session active. Closing it does not stop the Oracle worker.'
} catch {
 if (!$tunnel.HasExited) { Stop-Process -Id $tunnel.Id -ErrorAction SilentlyContinue }
 throw
}
