[CmdletBinding()]
param([Parameter(Mandatory)][string]$OutputPath)
$ErrorActionPreference = 'Stop'

function Index-Filters($Items) {
    $index = @{}
    foreach ($item in $Items) { $index[$item.InstanceID] = $item }
    return $index
}
function Port-Match($Ports) {
    foreach ($item in $Ports) {
        foreach ($part in "$item".Split(',')) {
            $part = $part.Trim()
            if ($part -eq 'Any' -or $part -eq '5432') { return 'Matches' }
            if ($part -match '^(\d+)-(\d+)$') {
                if ([int]$Matches[1] -le 5432 -and [int]$Matches[2] -ge 5432) { return 'Matches' }
            } elseif ($part -notmatch '^\d+$') { return 'SymbolicPortRequiresReview' }
        }
    }
    return 'NoMatch'
}
$stores = @{}
foreach ($store in @('PersistentStore', 'ActiveStore')) {
    $rules = @(Get-NetFirewallRule -PolicyStore $store -ErrorAction Stop)
    $ports = Index-Filters @(Get-NetFirewallPortFilter -PolicyStore $store -ErrorAction Stop)
    $addresses = Index-Filters @(Get-NetFirewallAddressFilter -PolicyStore $store -ErrorAction Stop)
    $apps = Index-Filters @(Get-NetFirewallApplicationFilter -PolicyStore $store -ErrorAction Stop)
    $interfaces = Index-Filters @(Get-NetFirewallInterfaceFilter -PolicyStore $store -ErrorAction Stop)
    $security = Index-Filters @(Get-NetFirewallSecurityFilter -PolicyStore $store -ErrorAction Stop)
    $services = Index-Filters @(Get-NetFirewallServiceFilter -PolicyStore $store -ErrorAction Stop)
    $candidates = @()
    $fingerprints = @{}
    foreach ($rule in $rules) {
        $id = $rule.InstanceID
        if (-not $ports.ContainsKey($id) -or -not $addresses.ContainsKey($id) -or -not $interfaces.ContainsKey($id)) {
            throw "Audit tidak lengkap: filter rule tidak terbaca untuk $($rule.Name). Tidak boleh dianggap lolos."
        }
        $port = $ports[$id]
        $address = $addresses[$id]
        $app = $apps[$id]
        $iface = $interfaces[$id]
        $secure = $security[$id]
        $service = $services[$id]
        $record = [ordered]@{
            Name = $rule.Name; DisplayName = $rule.DisplayName
            Enabled = $rule.Enabled.ToString(); Direction = $rule.Direction.ToString()
            Action = $rule.Action.ToString(); Profile = $rule.Profile.ToString()
            Protocol = "$($port.Protocol)"; LocalPort = @($port.LocalPort); RemotePort = @($port.RemotePort)
            LocalAddress = @($address.LocalAddress); RemoteAddress = @($address.RemoteAddress)
            Program = $app.Program; Package = $app.Package; Service = $service.Service
            InterfaceAlias = @($iface.InterfaceAlias)
            Authentication = "$($secure.Authentication)"; Encryption = "$($secure.Encryption)"
            OverrideBlockRules = "$($secure.OverrideBlockRules)"
            LocalUser = $secure.LocalUser; RemoteUser = $secure.RemoteUser; RemoteMachine = $secure.RemoteMachine
            EdgeTraversalPolicy = "$($rule.EdgeTraversalPolicy)"
            PolicyStoreSource = $rule.PolicyStoreSource; PolicyStoreSourceType = "$($rule.PolicyStoreSourceType)"
        }
        $serialized = $record | ConvertTo-Json -Depth 6 -Compress
        $hasher = [Security.Cryptography.SHA256]::Create()
        try { $fingerprints[$rule.Name] = [BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($serialized))).Replace('-', '').ToLowerInvariant() }
        finally { $hasher.Dispose() }
        if ($record.Direction -eq 'Inbound' -and $record.Protocol -in @('TCP', '6', 'Any', '256')) {
            $match = Port-Match $port.LocalPort
            if ($match -ne 'NoMatch') {
                $record.PortAssessment = $match
                $candidates += [pscustomobject]$record
            }
        }
    }
    $stores[$store] = [ordered]@{
        TotalRuleCount = $rules.Count
        InboundCandidatesForTcp5432 = $candidates
        RuleFingerprints = $fingerprints
    }
}
$report = [ordered]@{
    Timestamp = (Get-Date).ToString('o')
    Profiles = @(Get-NetFirewallProfile -PolicyStore ActiveStore | Select-Object Name,Enabled,DefaultInboundAction,AllowInboundRules,AllowLocalFirewallRules,AllowLocalIPsecRules)
    NetworkProfiles = @(Get-NetConnectionProfile | Select-Object InterfaceAlias,NetworkCategory,IPv4Connectivity)
    PhysicalAdapters = @(Get-NetAdapter -Physical | Select-Object Name,Status)
    Listeners = @(Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,OwningProcess)
    DatabaseConnections = @(Get-NetTCPConnection -LocalPort 5432 -State Established -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,RemoteAddress,RemotePort)
    Stores = $stores
}
$report | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $OutputPath -Encoding UTF8
foreach ($store in @('PersistentStore', 'ActiveStore')) {
    $candidates = $stores[$store].InboundCandidatesForTcp5432
    [pscustomobject]@{
        Store = $store; Rules = $stores[$store].TotalRuleCount; Candidates = $candidates.Count
        EnabledCandidates = @($candidates | Where-Object Enabled -eq 'True').Count
        EnabledOverrideBlockRules = @($candidates | Where-Object { $_.Enabled -eq 'True' -and $_.OverrideBlockRules -eq 'True' }).Count
    }
}
