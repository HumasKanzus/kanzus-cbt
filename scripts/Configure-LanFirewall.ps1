[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateRange(1, 65535)][int]$AppPort = 3001,
    [ValidateRange(1, 65535)][int]$DatabasePort = 5432
)

$ErrorActionPreference = 'Stop'
if ($AppPort -eq $DatabasePort) { throw 'Port aplikasi dan PostgreSQL harus berbeda.' }
$principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $WhatIfPreference -and -not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Jalankan PowerShell sebagai Administrator. Gunakan -WhatIf untuk meninjau tanpa perubahan.'
}
$nodePath = (Get-Command node.exe -ErrorAction Stop).Source
$interfaces = @(Get-NetAdapter -Physical | Where-Object Status -ne 'Disabled' | Select-Object -ExpandProperty Name)
if ($interfaces.Count -eq 0) { throw 'Interface jaringan fisik tidak ditemukan; tidak mengubah firewall.' }

# These two named rules belong to this project. Existing unrelated rules are preserved.
$rules = @(
    @{
        Name = 'Kanzus-CBT-Database-Network-Block'
        DisplayName = 'KANZUS CBT - Block PostgreSQL on physical network interfaces'
        Direction = 'Inbound'; Action = 'Block'; Enabled = 'True'; Profile = 'Any'
        Protocol = 'TCP'; LocalPort = $DatabasePort; RemoteAddress = 'Any'
        InterfaceAlias = $interfaces; Program = 'Any'
    },
    @{
        Name = 'Kanzus-CBT-Application-LAN-Allow'
        DisplayName = 'KANZUS CBT - Application from local subnet'
        Direction = 'Inbound'; Action = 'Allow'; Enabled = 'True'; Profile = 'Any'
        Protocol = 'TCP'; LocalPort = $AppPort; RemoteAddress = 'LocalSubnet'
        InterfaceAlias = $interfaces; Program = $nodePath
    }
)
foreach ($rule in $rules) {
    $description = "Action=$($rule.Action); TCP port=$($rule.LocalPort); remote=$($rule.RemoteAddress); interfaces=$($interfaces -join ', ')"
    if ($PSCmdlet.ShouldProcess($rule.Name, $description)) {
        $existing = Get-NetFirewallRule -Name $rule.Name -ErrorAction SilentlyContinue
        if ($existing) {
            $updateRule = $rule.Clone()
            $updateRule.Remove('DisplayName')
            $updateRule.NewDisplayName = $rule.DisplayName
            Set-NetFirewallRule @updateRule | Out-Null
        }
        else { New-NetFirewallRule @rule | Out-Null }
    }
}
if (-not $WhatIfPreference) {
    Get-NetFirewallRule -Name $rules.Name | Select-Object Name,Enabled,Direction,Action,Profile
    Write-Output 'Rule diterapkan. Verifikasi db:check dari server dan akses web serta port database dari perangkat kedua.'
}
