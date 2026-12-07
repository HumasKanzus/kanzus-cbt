[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cache = Join-Path $root '.cache'
$resultPath = Join-Path $cache 'firewall-admin-result.json'
$logPath = Join-Path $cache 'firewall-admin.log'
$result = [ordered]@{ StartedAt = (Get-Date).ToString('o'); Administrator = $false; ScriptExitCode = $null; Status = 'Starting' }
$exitCode = 1
try {
    $principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
    $result.Administrator = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $result.Administrator) { throw 'Proses ini tidak memiliki token Windows Administrator.' }
    Start-Transcript -LiteralPath $logPath -Force | Out-Null
    $beforePath = Join-Path $root 'docs/verification/firewall-before.json'
    $afterPath = Join-Path $root 'docs/verification/firewall-after.json'
    & (Join-Path $PSScriptRoot 'Audit-PostgresFirewall.ps1') -OutputPath $beforePath
    $before = Get-Content -LiteralPath $beforePath -Raw | ConvertFrom-Json
    $bypass = @($before.Stores.ActiveStore.InboundCandidatesForTcp5432 | Where-Object { $_.Enabled -eq 'True' -and $_.OverrideBlockRules -eq 'True' })
    $remoteDb = @($before.DatabaseConnections | Where-Object { $_.RemoteAddress -notin @('127.0.0.1', '::1', '::ffff:127.0.0.1') })
    if ($bypass.Count -gt 0 -or $remoteDb.Count -gt 0) {
        $result.Status = 'StoppedBeforeChanges'; $result.BypassRuleCount = $bypass.Count; $result.ExistingRemoteDbConnections = $remoteDb.Count
        throw 'Ditemukan bypass rule atau koneksi database non-loopback aktif. Hentikan perubahan dan tinjau konflik terlebih dahulu.'
    }
    # Run the audited script in a real Administrator child process without -WhatIf.
    $shell = Join-Path $PSHOME 'powershell.exe'
    $script = Join-Path $PSScriptRoot 'Configure-LanFirewall.ps1'
    & $shell -NoProfile -File $script
    $result.ScriptExitCode = $LASTEXITCODE
    if ($LASTEXITCODE -ne 0) { throw "Configure-LanFirewall.ps1 gagal dengan exit code $LASTEXITCODE." }
    & (Join-Path $PSScriptRoot 'Audit-PostgresFirewall.ps1') -OutputPath $afterPath
    $after = Get-Content -LiteralPath $afterPath -Raw | ConvertFrom-Json
    $changed = @()
    $owned = @('Kanzus-CBT-Database-Network-Block', 'Kanzus-CBT-Application-LAN-Allow')
    foreach ($store in @('PersistentStore', 'ActiveStore')) {
        $old = $before.Stores.$store.RuleFingerprints
        $new = $after.Stores.$store.RuleFingerprints
        foreach ($property in $old.PSObject.Properties) {
            if ($property.Name -notin $owned -and $new.($property.Name) -ne $property.Value) {
                $changed += "$store/$($property.Name)"
            }
        }
        foreach ($property in $new.PSObject.Properties) {
            if ($property.Name -notin $owned -and -not $old.PSObject.Properties[$property.Name]) {
                $changed += "$store/$($property.Name)"
            }
        }
    }
    $result.UnrelatedRuleChanges = $changed
    if ($changed.Count -gt 0) { throw 'Snapshot mendeteksi perubahan rule non-KANZUS. Tidak menghapus atau memulihkan otomatis; tinjau log.' }
    $result.Status = 'AppliedAndAudited'; $exitCode = 0
} catch {
    if ($result.Status -ne 'StoppedBeforeChanges') { $result.Status = 'Failed' }
    $result.Error = $_.Exception.Message
} finally {
    $result.CompletedAt = (Get-Date).ToString('o')
    $result.WrapperExitCode = $exitCode
    $result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $resultPath -Encoding UTF8
    try { Stop-Transcript | Out-Null } catch { }
}
exit $exitCode
