@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set "REPO=https://github.com/yunsub2002/yscomnaverclip.git"
set "SITE=https://yunsub2002.github.io/yscomnaverclip/?tab=ig"
title 클립메이커 GitHub 업로드

echo.
echo ==============================================
echo   클립메이커 + 오늘의 피드 GitHub 업로드
echo ==============================================
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo [!] Git이 설치되어 있지 않아요.
  choice /c YN /m "지금 Git을 자동으로 설치할까요"
  if errorlevel 2 goto :nogit
  winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
  echo.
  echo 설치가 끝나면 이 창을 닫고 upload.bat 을 다시 실행해 주세요.
  pause
  exit /b
)

if not exist ".git" (
  echo [1/4] 처음 실행: 이 폴더를 GitHub 저장소와 연결하는 중...
  git init -q -b main
  git remote add origin %REPO%
  git fetch -q origin main || goto :fail
  git reset -q origin/main
) else (
  echo [1/4] GitHub 최신 내용 확인 중...
  git fetch -q origin main || goto :fail
)

git config user.name >nul 2>nul || git config user.name "yunsub2002"
git config user.email >nul 2>nul || git config user.email "yunsub2002@users.noreply.github.com"

echo [2/4] 올릴 파일 담는 중 (index.html, README.md, feeds 폴더)...
if exist "trendbot\trend_clips.yml" (
  if not exist ".github\workflows" mkdir ".github\workflows"
  copy /y "trendbot\trend_clips.yml" ".github\workflows\trend_clips.yml" >nul
)
git add index.html README.md upload.bat
if exist feeds git add feeds
if exist trendbot git add trendbot
if exist .github git add .github

git diff --cached --quiet
if not errorlevel 1 (
  echo.
  echo 바뀐 내용이 없어요. 이미 최신 상태예요.
  goto :done
)

echo [3/4] 기록 남기는 중...
git commit -q -m "Update clipmaker and daily feed %date%" || goto :fail
git pull -q --rebase origin main || goto :fail

echo [4/4] GitHub로 올리는 중... (처음 한 번은 GitHub 로그인 창이 떠요)
git push -q origin HEAD:main || goto :fail

echo.
echo ✅ 업로드 완료! 1~2분 뒤 사이트에 반영돼요.
:done
echo    %SITE%
echo.
choice /c YN /t 15 /d N /m "사이트를 지금 열까요"
if errorlevel 2 exit /b
start "" "%SITE%"
exit /b

:nogit
echo Git을 설치한 뒤 다시 실행해 주세요: https://git-scm.com/download/win
start "" "https://git-scm.com/download/win"
pause
exit /b

:fail
echo.
echo [X] 업로드 중 문제가 생겼어요. 위의 영어 메시지를 Claude에게 보여 주세요.
pause
exit /b 1
