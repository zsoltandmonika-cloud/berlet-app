param(
 [string]$DevKit = "$HOME\sign-in-with-chatgpt-devkit",
 [ValidateSet('sol','astra','reverse')][string]$Mode = 'sol',
 [switch]$FastPrep,
 [switch]$LegacyMedia,
 [switch]$RestoreOnly
)
$ErrorActionPreference = 'Stop'
$env:SHO_NATIVE_MODE = $Mode
$env:SHO_NATIVE_FAST_PREP = if ($FastPrep) { '1' } else { '0' }
$env:SHO_NATIVE_MEDIA_MODE = if ($LegacyMedia) { 'legacy' } else { 'adaptive' }
Remove-Item Env:SHO_NATIVE_MODEL_CHECKED_AT -ErrorAction SilentlyContinue
$DevKit = (Resolve-Path $DevKit).Path
$src = Join-Path $DevKit 'packages\local\src\responses.ts'
$media = Join-Path $DevKit 'sho-native-media-v015.mjs'
$backup = "$src.sho-native-pilot-original"
$bridge = Join-Path $PSScriptRoot 'bridge.mjs'
$worker = Join-Path $PSScriptRoot 'worker.mjs'
if (!(Test-Path $src)) { throw 'DevKit SDK missing' }
if ($RestoreOnly) {
 if (!(Test-Path $backup)) { throw 'No pilot backup found' }
 [IO.File]::WriteAllBytes($src,[IO.File]::ReadAllBytes($backup))
 Push-Location $DevKit
 try { npm.cmd run build --workspace @siwc/local; if($LASTEXITCODE -ne 0){throw 'Restore build failed'} } finally { Pop-Location }
 Remove-Item -LiteralPath $backup
 Write-Host 'SDK_RESTORED'
 return
}
if (!(Test-Path $media)) { throw 'Frozen v0.15 media module missing' }
if (Test-Path $backup) { throw 'Previous pilot backup exists. Stop the old pilot; use -RestoreOnly if required.' }
$mediaHash = (Get-FileHash $media -Algorithm SHA256).Hash
node --check $bridge
if ($LASTEXITCODE -ne 0) { throw 'Bridge syntax check failed' }
node --check $worker
if ($LASTEXITCODE -ne 0) { throw 'Worker syntax check failed' }
node --check (Join-Path $PSScriptRoot 'media-adaptive.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Adaptive media syntax check failed' }
node (Join-Path $PSScriptRoot 'adaptive-self-test.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Adaptive policy self-test failed; SDK unchanged' }
$telemetry = Join-Path $PSScriptRoot 'telemetry.mjs'
node $telemetry --self-test
if ($LASTEXITCODE -ne 0) { throw 'Telemetry self-test failed; SDK unchanged' }
node $bridge --self-test
if ($LASTEXITCODE -ne 0) { throw 'UI adapter self-test failed; SDK unchanged' }
node $worker $DevKit --preflight
if ($LASTEXITCODE -ne 0) { throw 'Existing local plan session or model not verified; SDK unchanged' }
if ($FastPrep) { $env:SHO_NATIVE_MODEL_CHECKED_AT = [string]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()); Write-Host 'NATIVE_FAST_PREP_PREFLIGHT_OK' }
$original = [IO.File]::ReadAllBytes($src)
$code = [IO.File]::ReadAllText($src)
if ([regex]::Matches($code,[regex]::Escape('store: false,')).Count -ne 1 -or
    [regex]::Matches($code,[regex]::Escape('if (!isObject(event)) continue;')).Count -ne 1 -or
    $code.Contains('__shoMediaEvent')) { throw 'SDK baseline mismatch; no SDK modification' }
$tools = @'
...( (globalThis as typeof globalThis & { __shoCompilerPhase?: boolean }).__shoCompilerPhase
 ? { reasoning: { effort: "low" as const } }
 : { tools: [{ type: "web_search" as const }], include: ["web_search_call.action.sources"] as never, tool_choice: "auto" as const, parallel_tool_calls: true, ...((globalThis as typeof globalThis & { __shoReasoningEffort?: string }).__shoReasoningEffort === "high" ? { reasoning: { effort: "high" as const } } : (globalThis as typeof globalThis & { __shoReasoningEffort?: string }).__shoReasoningEffort === "low" ? { reasoning: { effort: "low" as const } } : {}) } ),
store: false,
'@
$events = @'
if (!isObject(event)) continue;
try {
  (globalThis as typeof globalThis & {
    __shoMediaEvent?: (event: unknown) => void
  }).__shoMediaEvent?.(event);
} catch {}
'@
$patched = $code.Replace('store: false,',$tools).Replace('if (!isObject(event)) continue;',$events)
# Create an exclusive recovery backup before changing the local SDK.
$lock = [IO.File]::Open($backup,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try { $lock.Write($original,0,$original.Length); $lock.Flush() } finally { $lock.Dispose() }
Push-Location $DevKit
try {
 [IO.File]::WriteAllText($src,$patched)
 npm.cmd run build --workspace @siwc/local
 if ($LASTEXITCODE -ne 0) { throw 'Pilot SDK build failed' }
 Write-Host "Native Local mode: $Mode. Reverse uses two existing-plan calls; no paid fallback."
 node $bridge $DevKit
 if ($LASTEXITCODE -ne 0) { throw 'Local bridge stopped with an error' }
} finally {
 [IO.File]::WriteAllBytes($src,$original)
 try {
  npm.cmd run build --workspace @siwc/local
  if ($LASTEXITCODE -ne 0) { throw 'Restore build failed; backup retained' }
  Remove-Item -LiteralPath $backup
  Write-Host 'SDK_RESTORED'
 } finally { Pop-Location }
 if ((Get-FileHash $media -Algorithm SHA256).Hash -ne $mediaHash) { throw 'Media hash changed unexpectedly' }
 Write-Host 'MEDIA_V015_UNCHANGED'
}
