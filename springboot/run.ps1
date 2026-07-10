# [김도희] Spring Boot 로컬 실행 스크립트 (8080 포트 정리 후 bootRun, .env 자동 로드)
# 로컬 개발 서버 실행 (.env 자동 로드는 build.gradle bootRun에서 처리)
$port = 8080
$existing = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique

if ($existing) {
    Write-Host "포트 $port 사용 중 (PID: $($existing -join ', ')). 기존 프로세스를 종료합니다."
    $existing | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 1
}

Write-Host "Spring Boot 시작 중... (.env 자동 적용)"
.\gradlew.bat bootRun
