@echo off
title Stop CyberTwin Servers
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Stop-Servers.ps1"
