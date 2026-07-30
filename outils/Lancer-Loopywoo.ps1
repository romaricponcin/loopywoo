# ═══════════════════════════════════════════════════════════════
#  Loopywoo — lanceur local
#
#  Loopywoo a besoin d'être servi par un serveur web : ouvrir
#  index.html directement (file://) ne marche pas, les navigateurs
#  refusent d'y charger des modules JavaScript et l'AudioWorklet.
#
#  Ce script sert le dossier du projet, puis ouvre le navigateur en
#  mode application (fenêtre sans barre d'adresse). Il utilise Python
#  s'il est installé, sinon son propre petit serveur.
# ═══════════════════════════════════════════════════════════════

param(
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent $PSScriptRoot

function Test-PortLibre {
    param([int]$Numero)
    try {
        $ecouteur = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Numero)
        $ecouteur.Start()
        $ecouteur.Stop()
        return $true
    } catch {
        return $false
    }
}

# Windows réserve certaines plages de ports : on cherche le premier libre.
$portChoisi = 0
foreach ($candidat in $Port..($Port + 20)) {
    if (Test-PortLibre $candidat) { $portChoisi = $candidat; break }
}
if ($portChoisi -eq 0) {
    Write-Host "Aucun port libre entre $Port et $($Port + 20)." -ForegroundColor Red
    Read-Host "Appuie sur Entree pour fermer"
    exit 1
}

$adresse = "http://localhost:$portChoisi/"

# ── Choix du serveur ────────────────────────────────────────────
$python = $null
foreach ($nom in @('py', 'python')) {
    $commande = Get-Command $nom -ErrorAction SilentlyContinue
    if ($commande) { $python = $commande.Source; break }
}

$processusServeur = $null

if ($python) {
    Write-Host "Demarrage du serveur (Python) sur $adresse" -ForegroundColor DarkGray
    $arguments = if ($python -like '*py.exe') { @('-3', '-m', 'http.server', "$portChoisi") }
                 else { @('-m', 'http.server', "$portChoisi") }
    $processusServeur = Start-Process -FilePath $python -ArgumentList $arguments `
        -WorkingDirectory $racine -WindowStyle Hidden -PassThru
} else {
    Write-Host "Python absent : demarrage du serveur interne sur $adresse" -ForegroundColor DarkGray

    $typesMime = @{
        '.html' = 'text/html; charset=utf-8'
        '.js' = 'text/javascript; charset=utf-8'
        '.css' = 'text/css; charset=utf-8'
        '.json' = 'application/json; charset=utf-8'
        '.webmanifest' = 'application/manifest+json; charset=utf-8'
        '.png' = 'image/png'
        '.svg' = 'image/svg+xml'
        '.wav' = 'audio/wav'
        '.md' = 'text/markdown; charset=utf-8'
    }

    # Boucle de service dans un travail en arrière-plan
    $null = Start-Job -Name 'LoopywooServeur' -ScriptBlock {
        param($racine, $adresse, $typesMime)
        $ecouteur = [System.Net.HttpListener]::new()
        $ecouteur.Prefixes.Add($adresse)
        $ecouteur.Start()
        while ($ecouteur.IsListening) {
            try {
                $contexte = $ecouteur.GetContext()
                $chemin = [System.Uri]::UnescapeDataString($contexte.Request.Url.AbsolutePath)
                if ($chemin -eq '/') { $chemin = '/index.html' }
                $fichier = Join-Path $racine ($chemin.TrimStart('/') -replace '/', '\')
                if ((Test-Path $fichier -PathType Leaf) -and $fichier.StartsWith($racine)) {
                    $octets = [System.IO.File]::ReadAllBytes($fichier)
                    $extension = [System.IO.Path]::GetExtension($fichier).ToLower()
                    $contexte.Response.ContentType = if ($typesMime.ContainsKey($extension)) { $typesMime[$extension] } else { 'application/octet-stream' }
                    $contexte.Response.OutputStream.Write($octets, 0, $octets.Length)
                } else {
                    $contexte.Response.StatusCode = 404
                }
                $contexte.Response.Close()
            } catch { }
        }
    } -ArgumentList $racine, $adresse, $typesMime
}

# ── Attente que le serveur reponde ──────────────────────────────
$pret = $false
foreach ($essai in 1..40) {
    Start-Sleep -Milliseconds 150
    try {
        $null = Invoke-WebRequest -Uri $adresse -UseBasicParsing -TimeoutSec 2
        $pret = $true
        break
    } catch { }
}

if (-not $pret) {
    Write-Host "Le serveur n'a pas repondu." -ForegroundColor Red
    if ($processusServeur) { Stop-Process -Id $processusServeur.Id -Force -ErrorAction SilentlyContinue }
    Get-Job -Name 'LoopywooServeur' -ErrorAction SilentlyContinue | Remove-Job -Force
    Read-Host "Appuie sur Entree pour fermer"
    exit 1
}

# ── Ouverture du navigateur en mode application ─────────────────
$navigateurs = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$navigateur = $navigateurs | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($navigateur) {
    Start-Process -FilePath $navigateur -ArgumentList "--app=$adresse"
} else {
    Start-Process $adresse   # navigateur par defaut, en onglet
}

Write-Host ""
Write-Host "  Loopywoo tourne sur $adresse" -ForegroundColor Green
Write-Host ""
Write-Host "  Laisse cette fenetre ouverte pendant que tu joues."
Write-Host "  Ferme-la (ou Ctrl+C) pour arreter le serveur."
Write-Host ""

try {
    while ($true) { Start-Sleep -Seconds 3600 }
} finally {
    if ($processusServeur) { Stop-Process -Id $processusServeur.Id -Force -ErrorAction SilentlyContinue }
    Get-Job -Name 'LoopywooServeur' -ErrorAction SilentlyContinue | Remove-Job -Force
}
