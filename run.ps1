$ImageName = "gemini-cli-wrapper"
$ContainerName = "gemini-api"
$HostGeminiDir = "$HOME\.gemini"
$ApiUrl = "http://127.0.0.1:8080/v1/chat/completions"
function Get-T { return [Math]::Round(([DateTimeOffset]::Now.ToUnixTimeMilliseconds()), 0) }
Write-Host "--- Start Analysis ---"
Push-Location $PSScriptRoot
$t1 = Get-T
docker build -t $ImageName . > $null
$t2 = Get-T
docker stop $ContainerName > $null 2>&1
docker rm $ContainerName > $null 2>&1
$AuthFiles = @("accesstoken.txt", "google_accounts.json", "oauth_creds.json", "installation_id", "settings.json", "state.json")
$Mounts = @()
foreach ($f in $AuthFiles) { if (Test-Path "$HostGeminiDir\$f") { $Mounts += "-v"; $Mounts += "${HostGeminiDir}\${f}:/root/.gemini/${f}" } }

# Mount Project Skills
$ProjectRoot = Resolve-Path "$PSScriptRoot/../../"
$ProjectSkillsDir = Join-Path $ProjectRoot ".gemini/skills"
if (Test-Path $ProjectSkillsDir) {
    $Mounts += "-v"
    $Mounts += "${ProjectSkillsDir}:/root/.gemini/skills"
}

# Mount Global Extensions (Optional but useful for many skills)
$GlobalExtensionsDir = Join-Path $HostGeminiDir "extensions"
if (Test-Path $GlobalExtensionsDir) {
    $Mounts += "-v"
    $Mounts += "${GlobalExtensionsDir}:/root/.gemini/extensions"
}

docker run -d --name $ContainerName $Mounts -p 8080:8080 $ImageName > $null
Start-Sleep -Seconds 5
$t3 = Get-T
$TestBody = @{ model="diag"; messages=@(@{role="user"; content="Hello"}) } | ConvertTo-Json
try {
    $r = Invoke-RestMethod -Method Post -Uri $ApiUrl -ContentType "application/json" -Body $TestBody
    $t4 = Get-T
    Write-Host "1. Build: $(($t2-$t1)/1000)s"
    Write-Host "2. Setup: $(($t3-$t2)/1000)s"
    Write-Host "3. API:   $(($t4-$t3)/1000)s"
    Write-Host "Result: $($r.choices[0].message.content)"
    
    Write-Host "`n--- Starting Streaming Test ---"
    node test-stream.js
    
    docker logs $ContainerName
} catch {
    Write-Host "Error occurred: $_"
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $respBody = $reader.ReadToEnd()
        Write-Host "Response Body: $respBody"
    }
    docker logs $ContainerName
} finally {
    Pop-Location
}
Write-Host "--- End ---"
