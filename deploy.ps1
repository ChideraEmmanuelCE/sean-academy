$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
Set-Location $root

function Refresh-Path {
  $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$machinePath;$userPath"
}

function Ensure-Tool {
  param([string]$Command, [string]$PackageId)
  if (Get-Command $Command -ErrorAction SilentlyContinue) { return }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw "Install $Command and rerun this script. Windows Package Manager (winget) is not available."
  }
  Write-Host "Installing $Command from $PackageId..."
  & winget install --id $PackageId --exact --accept-source-agreements --accept-package-agreements
  if ($LASTEXITCODE -ne 0) { throw "winget could not install $Command." }
  Refresh-Path
  if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) {
    throw "$Command was installed. Close and reopen the terminal, then rerun this script."
  }
}

function Invoke-Checked {
  param([string]$Command, [string[]]$Arguments)
  & $Command @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE." }
}

function Read-SecretValue {
  param([string]$Prompt)
  $secure = Read-Host $Prompt -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

function Set-VercelEnvironmentVariables {
  param([hashtable]$Variables, [string]$Environments = "production,preview")
  $payload = (($Variables.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join "`n") + "`n"
  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = $env:ComSpec
  $startInfo.Arguments = "/d /c npx.cmd --yes vercel@latest env set --file - --environment $Environments --type secret --force"
  $startInfo.WorkingDirectory = $root
  $startInfo.UseShellExecute = $false
  $startInfo.RedirectStandardInput = $true
  $process = [System.Diagnostics.Process]::Start($startInfo)
  try {
    $process.StandardInput.Write($payload)
    $process.StandardInput.Close()
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw "Vercel could not set environment variables." }
  } finally {
    $process.Dispose()
  }
}

function Deploy-Production {
  $output = & npx.cmd --yes vercel@latest deploy --prod --yes --no-color 2>&1
  $exitCode = $LASTEXITCODE
  $output | ForEach-Object { Write-Host $_ }
  if ($exitCode -ne 0) { throw "Vercel production deployment failed." }
  $text = $output -join "`n"
  $match = [regex]::Match($text, "(?im)^\s*Production:\s*(https://[^\s]+)")
  $url = if ($match.Success) { $match.Groups[1].Value } else {
    $match = [regex]::Match($text, "https://[a-z0-9.-]+\.vercel\.app", "IgnoreCase")
    $match.Value
  }
  if (-not $match.Success) { throw "Deployment succeeded, but its production URL could not be read from the CLI output." }
  return $url.TrimEnd("/")
}

Ensure-Tool "git" "Git.Git"
Ensure-Tool "node" "OpenJS.NodeJS.LTS"
Ensure-Tool "npm" "OpenJS.NodeJS.LTS"
Ensure-Tool "gh" "GitHub.cli"
$nodeVersion = (& node --version).Trim()
if ($nodeVersion -notmatch "^v(\d+)\.") { throw "Could not determine the installed Node.js version." }
if ([int]$Matches[1] -lt 22) { throw "Node.js 22 or newer is required. Update Node.js, then rerun this script." }

Write-Host "Running project build and tests..."
Invoke-Checked "npm.cmd" @("ci", "--ignore-scripts", "--no-audit", "--no-fund")
Invoke-Checked "npm.cmd" @("run", "build")
Invoke-Checked "npm.cmd" @("test")

$migrationDirectory = Join-Path $root "supabase\migrations"
if (-not (Test-Path $migrationDirectory)) {
  New-Item -ItemType Directory -Path $migrationDirectory | Out-Null
}
$schemaPath = Join-Path $root "supabase\schema.sql"
$migrationFiles = @(Get-ChildItem -LiteralPath $migrationDirectory -Filter "*.sql" -File)
if ($migrationFiles.Count -eq 0) {
  $migrationName = (Get-Date -Format "yyyyMMddHHmmss") + "_initial_school_schema.sql"
  Copy-Item -LiteralPath $schemaPath -Destination (Join-Path $migrationDirectory $migrationName)
} elseif ($migrationFiles.Count -ne 1 -or $migrationFiles[0].Name -notmatch "_initial_school_schema\.sql$") {
  throw "Existing Supabase migrations were found. Review migration history before using this first-deploy script."
} elseif ((Get-FileHash -LiteralPath $schemaPath).Hash -ne (Get-FileHash -LiteralPath $migrationFiles[0].FullName).Hash) {
  throw "schema.sql changed after the initial migration was created. Add a follow-up migration instead of rewriting migration history."
}

$projectRef = Read-Host "Supabase project reference (Dashboard → Project Settings → General)"
if (-not $projectRef) { throw "Supabase project reference is required." }
if (-not (Test-Path (Join-Path $root "supabase\config.toml")) -and
    -not (Test-Path (Join-Path $root "supabase\config.json")) -and
    -not (Test-Path (Join-Path $root "supabase\config.jsonc"))) {
  Invoke-Checked "npx.cmd" @("--yes", "supabase@latest", "init")
}
& npx.cmd --yes supabase@latest projects list *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Sign in to Supabase CLI. Create a personal access token under Supabase Dashboard → Account → Access Tokens."
  Invoke-Checked "npx.cmd" @("--yes", "supabase@latest", "login")
}
$linkedRefPath = Join-Path $root "supabase\.temp\project-ref"
$linkedRef = if (Test-Path -LiteralPath $linkedRefPath) { (Get-Content -LiteralPath $linkedRefPath -Raw).Trim() } else { "" }
if ($linkedRef -ne $projectRef) {
  Invoke-Checked "npx.cmd" @("--yes", "supabase@latest", "link", "--project-ref", $projectRef)
}
$confirmDatabase = Read-Host "This applies the initial schema to the linked database; use a new/empty project. Type APPLY to continue"
if ($confirmDatabase -cne "APPLY") { throw "Database migration cancelled." }
Invoke-Checked "npx.cmd" @("--yes", "supabase@latest", "db", "push", "--yes")

if (-not (Test-Path (Join-Path $root ".git"))) {
  git init --initial-branch=main
  if ($LASTEXITCODE -ne 0) { throw "Could not initialize the Git repository." }
} else {
  $gitRoot = [IO.Path]::GetFullPath((git rev-parse --show-toplevel).Trim()).TrimEnd([char[]]@('\', '/'))
  $expectedRoot = [IO.Path]::GetFullPath($root).TrimEnd([char[]]@('\', '/'))
  if (-not $gitRoot.Equals($expectedRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw "The existing Git root does not match this project folder."
  }
}
git check-ignore --no-index -q .env.local
if ($LASTEXITCODE -ne 0) { throw ".env.local is not ignored by .gitignore; refusing to stage project files." }

$gitName = git config user.name
if (-not $gitName) {
  $gitName = Read-Host "Git commit author name"
  git config user.name $gitName
}
$gitEmail = git config user.email
if (-not $gitEmail) {
  $gitEmail = Read-Host "Git commit author email"
  git config user.email $gitEmail
}
git add --all
if ($LASTEXITCODE -ne 0) { throw "Git could not stage the project." }
git diff --cached --quiet
if ($LASTEXITCODE -eq 1) {
  git commit -m "Prepare Sean Online School deployment" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
  if ($LASTEXITCODE -ne 0) { throw "Git could not create the deployment commit." }
} elseif ($LASTEXITCODE -ne 0) {
  throw "Git could not inspect staged project changes."
}

& gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Sign in to GitHub in the browser window opened by GitHub CLI."
  Invoke-Checked "gh" @("auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web")
}
$origin = git remote get-url origin 2>$null
if ($LASTEXITCODE -eq 0 -and $origin) {
  $repoName = (($origin.TrimEnd("/") -replace "\.git$", "") -split "[/:]")[-1]
  $branch = (git branch --show-current).Trim()
  Invoke-Checked "git" @("push", "-u", "origin", $branch)
} else {
  $repoName = Read-Host "GitHub repository name [sean-online-school]"
  if (-not $repoName) { $repoName = "sean-online-school" }
  if ($repoName -notmatch "^[A-Za-z0-9._-]+$") { throw "Repository name contains unsupported characters." }
  $visibility = Read-Host "Repository visibility: private or public [private]"
  if (-not $visibility) { $visibility = "private" }
  if ($visibility -notin @("private", "public")) { throw "Choose private or public repository visibility." }
  $visibilityFlag = if ($visibility -eq "public") { "--public" } else { "--private" }
  Invoke-Checked "gh" @("repo", "create", $repoName, $visibilityFlag, "--source", ".", "--remote", "origin", "--push")
}

& npx.cmd --yes vercel@latest whoami *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Sign in to Vercel CLI."
  Invoke-Checked "npx.cmd" @("--yes", "vercel@latest", "login")
}
Invoke-Checked "npx.cmd" @("--yes", "vercel@latest", "link", "--yes", "--project", $repoName)

$supabaseUrl = Read-Host "Supabase Project URL (Dashboard → Project Settings → API)"
if ($supabaseUrl -notmatch "^https://[a-z0-9-]+\.supabase\.co/?$") { throw "Enter the HTTPS Supabase project URL." }
$anonKey = Read-SecretValue "Supabase anon/public key"
$serviceRoleKey = Read-SecretValue "Supabase legacy service_role key (server-only)"
$paystackKey = Read-SecretValue "Paystack TEST secret key (must start with sk_test_)"
if (-not $anonKey -or -not $serviceRoleKey) { throw "Supabase keys cannot be empty." }
if ($paystackKey -notmatch "^sk_test_.+") { throw "Only a Paystack TEST secret key is allowed." }

Set-VercelEnvironmentVariables @{
  SUPABASE_URL = $supabaseUrl.TrimEnd("/")
  SUPABASE_ANON_KEY = $anonKey
  SUPABASE_SERVICE_ROLE_KEY = $serviceRoleKey
  PAYSTACK_SECRET_KEY = $paystackKey
}

Write-Host "Creating an initial production deployment to obtain the stable Vercel origin..."
$firstUrl = Deploy-Production
Set-VercelEnvironmentVariables @{ APP_BASE_URL = $firstUrl } "production"
Write-Host "Redeploying with the final APP_BASE_URL..."
$liveUrl = Deploy-Production

Write-Host ""
Write-Host "Production site: $liveUrl"
Write-Host "Paystack TEST webhook to add in Paystack Dashboard → Settings → API Keys & Webhooks:"
Write-Host "$liveUrl/api/paystack/webhook"
Write-Host "Use Paystack TEST mode only. GitHub pushes are not auto-connected to Vercel by this CLI deployment."
