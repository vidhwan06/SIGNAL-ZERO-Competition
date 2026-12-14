@echo off
setlocal
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
if not exist "%CSC%" (echo .NET Framework 4.x compiler not found.& exit /b 1)
"%CSC%" /nologo /target:exe /platform:x64 /out:SIGNAL-ZERO.exe SignalZeroLauncher.cs
exit /b %ERRORLEVEL%
