@echo off
rem ---------------------------------------------------------------
rem  Loopywoo : double-clique ce fichier pour lancer l'application.
rem  Tout le travail est fait par outils\Lancer-Loopywoo.ps1
rem  (fichier volontairement sans accents : cmd.exe les digere mal)
rem ---------------------------------------------------------------
title Loopywoo
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0outils\Lancer-Loopywoo.ps1"
if errorlevel 1 pause
