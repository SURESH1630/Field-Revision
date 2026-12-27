@echo off
setlocal
cd /d "%~dp0"
title Field Revision
where java >nul 2>&1
if errorlevel 1 (
  echo Field Revision needs Java 21. Install a JDK 21 and reopen this file.
  pause
  exit /b 1
)
set "APP=field-revision.jar"
if exist "target\field-revision.jar" set "APP=target\field-revision.jar"
if not exist "%APP%" (
  echo Extract the entire ZIP first. For a source checkout, build as described in README.md.
  pause
  exit /b 1
)
if not defined PORT set "PORT=8080"
echo Field Revision
echo After startup, open http://127.0.0.1:%PORT%/ in your browser.
echo Keep this window open. Press Ctrl+C to stop.
echo.
java -jar "%APP%"
if errorlevel 1 (
  echo Check that Java 21 is installed and the port is free.
  pause
  exit /b 1
)
