# PowerShell script to extract process IDs from HTML and save to CSV
# Usage: .\extract_process_ids.ps1 -HtmlFile "html.txt" -CsvFile "process_ids.csv"

param(
    [Parameter(Mandatory=$true)]
    [string]$HtmlFile,
    
    [Parameter(Mandatory=$true)]
    [string]$CsvFile
)

try {
    # Check if input file exists
    if (-not (Test-Path $HtmlFile)) {
        Write-Host "✗ Error: File not found - $HtmlFile" -ForegroundColor Red
        exit 1
    }
    
    # Read HTML file
    $content = Get-Content $HtmlFile -Raw
    
    # Extract all process IDs using regex
    $matches = [regex]::Matches($content, 'data-process_id="([^"]*)"', 'IgnoreCase')
    $processIds = $matches | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique
    
    # Create CSV with header
    $csv = @("process_id") + $processIds
    $csv | Set-Content $CsvFile -Encoding UTF8
    
    Write-Host "✓ Successfully extracted $($processIds.Count) unique process IDs" -ForegroundColor Green
    Write-Host "✓ Saved to: $CsvFile" -ForegroundColor Green
}
catch {
    Write-Host "✗ Error: $_" -ForegroundColor Red
    exit 1
}
