@echo off
cd /d "%~dp0"
node QingYueLocal\preview.mjs %*
if errorlevel 1 pause
