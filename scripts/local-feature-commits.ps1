[CmdletBinding()]
param(
    [switch]$Apply,
    [switch]$Push
)

# This is a local operator script, deliberately excluded from its own commits.
# Preview is read-only. Apply requires confirmation and never force-pushes.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)

function Invoke-Git {
    & git @args
    if ($LASTEXITCODE -ne 0) { throw "Git command failed (exit $LASTEXITCODE)." }
}

$branch = (Invoke-Git branch --show-current).Trim()
$remote = (Invoke-Git remote get-url --push origin).Trim()
if ($branch -ne 'main' -or $remote -notmatch '^(https://github\.com/|git@github\.com:)mahesh2-lab/Electro(\.git)?$') {
    throw "Unexpected branch or origin. Review the repository first."
}
if (@(Invoke-Git diff --cached --name-only).Count -gt 0) {
    throw 'The index already contains staged changes. Review them before running this script.'
}
if ($Push -and -not $Apply) { throw '-Push requires -Apply.' }

$groups = [ordered]@{
    'chore: update project dependencies and development tooling' = @()
    'feat: expand circuit simulation and microcontroller support' = @()
    'refactor: improve circuit workbench and dashboard experience' = @()
    'feat: add privacy controls, legal policies and community moderation' = @()
    'security: isolate compilation and harden production deployment' = @()
    'feat: optimize public SEO and publish electronics learning guides' = @()
}
$keys = @($groups.Keys)
$excluded = @()
$records = @(Invoke-Git -c core.quotepath=false status --porcelain --untracked-files=all)
foreach ($record in $records) {
    if ($record.Length -lt 4) { continue }
    # Renames, copies and unusual quoted filenames require manual review.
    if ($record.Substring(0, 2) -match 'R|C|U' -or $record.Substring(3).StartsWith('"')) {
        throw "Review unsupported Git status record: $record"
    }
    $path = $record.Substring(3)
    if ($path -match '^(\.codemcp/|extracted-svgs-current/|skills/|skills-lock\.json$|scripts/local-feature-commits\.ps1$)') {
        $excluded += $path
        continue
    }
    if ($path -match '(^|/)(\.env(?:\.|$)|node_modules/|\.next/|[^/]+\.(?:pem|key|pfx|p12)$)') {
        throw "Sensitive or generated path needs manual review: $path"
    }
    if ($path -match '^(\.gitignore|PRODUCT\.md|eslint\.config\.mjs|package(?:-lock)?\.json|vitest\.config\.ts|src/test/)') {
        $group = 0
    } elseif ($path -match '^src/app/\(landing\)/(arduino-simulator|breadboard-simulator|electronics-tutorials|layout\.tsx|page\.tsx)' -or
              $path -match '^src/(app/(robots|sitemap)\.ts|app/landing\.module\.css|components/(SeoGuidePage|LandingClient|LandingScrollStory|LandingThreeCircuit|HeroCircuitArtwork|InteractiveCircuitLab)|content/seoGuides\.ts|lib/(seo\.ts|siteOrigin\.ts|__tests__/seo\.test\.ts))' -or
              $path -match '^(public/favicon\.svg|docs/seo-launch\.md)$') {
        $group = 5
    } elseif ($path -match '^(Dockerfile|docker-compose\.prod\.yml|next\.config\.mjs|docs/(production-compiler-isolation|launch-readiness|wsl-launch-verification|release-asset-inventory)\.|scripts/(compiler-runner|build-compiler-job|verify-compiler-runner|verify-launch-http|verify-launch-wsl|audit-release-assets)\.|src/proxy\.ts|src/app/api/(health|mcu|arduino)/|src/lib/(apiSecurity|mcuAvailability)\.ts|src/lib/__tests__/(publicSecurity|mcuRoutes)\.test\.ts|src/utils/requestBody\.ts|src/simulation/microcontrollers/core/(remoteCompiler|compileRouteHandler|compilerJob)\.ts|src/simulation/workers/RemoteSandbox)') {
        $group = 4
    } elseif ($path -match '^prisma/' -or
              $path -match '^src/app/\(landing\)/(acceptable-use|community-guidelines|contact|cookies|copyright|disclaimer|privacy|terms)/' -or
              $path -match '^src/app/\(app\)/(login|signup)/|^src/app/\(app\)/\(workspace\)/(profile|gallery)/|^src/app/api/(account|community|gallery|projects)/' -or
              $path -match '^src/(components/(AccountSettings|PrivacySettings|LegalPage|CommunityClient|CommunityDetailClient|LoginPage|SignOutButton)|content/legal\.ts|lib/(accountPrivacy|legal|projectLicensing|publicProject|db)\.ts|lib/__tests__/(accountPrivacy|legal|communityModeration|db|projectRoutes)\.test\.ts|utils/(auth|browserPrivacy)\.ts|utils/__tests__/browserPrivacy\.test\.ts)' -or
              $path -eq 'scripts/moderate-community.mjs') {
        $group = 3
    } elseif ($path -match '^(devices\.json|public/art/|public/audiofx/|src/art/|src/registry/|src/simulation/|src/components/arduino/|src/lib/(catalog|betaSettings)\.ts|src/components/(BetaSettings|betaOptions)|src/app/(api/devices/|devices\.json/)|src/store/|src/types/circuit\.ts|src/utils/(breadboard|schematicSymbols|sfx)\.ts|src/utils/__tests__/breadboard\.test\.ts|docs/microcontroller-compatibility\.md)') {
        $group = 1
    } elseif ($path -match '^(src/|public/assets/)') {
        $group = 2
    } else {
        throw "Unclassified path requires manual review: $path"
    }
    $groups[$keys[$group]] += $path
}

$plan = @()
foreach ($message in $keys) {
    $paths = @($groups[$message])
    if ($paths.Count -eq 0) { continue }
    $dates = @($paths | ForEach-Object {
        if (Test-Path -LiteralPath $_ -PathType Leaf) { (Get-Item -LiteralPath $_).LastWriteTime }
    })
    # The latest filesystem modification is a suggestion, not proof of authorship.
    $date = if ($dates.Count -gt 0) { $dates | Sort-Object -Descending | Select-Object -First 1 } else { Get-Date }
    $authorDate = ([DateTimeOffset]$date).ToString('yyyy-MM-ddTHH:mm:sszzz')
    $plan += [pscustomobject]@{ Message = $message; Paths = $paths; AuthorDate = $authorDate }
    Write-Host "`n$authorDate  $message ($($paths.Count) files)"
    $paths | ForEach-Object { Write-Host "  $_" }
}
Write-Host "`nExcluded $($excluded.Count) local/generated/third-party review files. They remain untouched."
$excluded | ForEach-Object { Write-Host "  $_" }
if (-not $Apply -or $plan.Count -eq 0) {
    Write-Host "`nPreview only. No Git changes made."
    return
}

Write-Host "`nReview the exact paths and dates. The date suggestions come from file timestamps; confirm or correct them to actual work dates. Shared files can make intermediate commits non-buildable."
$confirmation = Read-Host 'Type COMMIT to stage and create these feature commits'
if ($confirmation -cne 'COMMIT') { throw 'Cancelled; no commits created.' }
foreach ($entry in $plan) {
    $answer = Read-Host "Actual author date for '$($entry.Message)' (Enter accepts $($entry.AuthorDate))"
    if ($answer) {
        $parsed = [DateTimeOffset]::ParseExact($answer, 'yyyy-MM-ddTHH:mm:sszzz', [Globalization.CultureInfo]::InvariantCulture)
        if ($parsed -gt [DateTimeOffset]::Now) { throw 'Author date cannot be in the future.' }
        $entry.AuthorDate = $parsed.ToString('yyyy-MM-ddTHH:mm:sszzz')
    }
}

if ($Push) {
    # Do not start committing against a stale main branch.
    Invoke-Git fetch origin main
    $head = (Invoke-Git rev-parse HEAD).Trim()
    $upstream = (Invoke-Git rev-parse origin/main).Trim()
    if ($head -ne $upstream) { throw 'Local and remote main differ. Reconcile history manually; no force push.' }
}
foreach ($entry in $plan) {
    Invoke-Git --literal-pathspecs add -- @($entry.Paths)
    Invoke-Git diff --cached --stat
    Invoke-Git commit "--date=$($entry.AuthorDate)" -m $entry.Message
}
Invoke-Git log -n $plan.Count '--format=%h %aI %s'
if ($Push) {
    Invoke-Git push origin main
    Write-Host 'Feature commits pushed successfully.'
}
