# Expo Release Harness

`expo-release-harness`는 Expo/EAS 앱을 스토어 제출 전에 점검하는 작은 릴리즈 체크 CLI입니다.
실제 빌드를 만들기 전 `app.json`, `eas.json`, `package.json`을 읽고 배포를 막아야 하는 항목과 경고 항목을 분리합니다.

## 왜 만들었나

Expo 앱은 개발보다 출시 직전에 실수가 자주 납니다.
번들 ID, Android package, EAS Build profile, OTA `runtimeVersion`, submit profile이 엇갈리면 빌드는 성공해도 제출이나 업데이트 운영에서 문제가 생깁니다.

이 하네스는 오늘의 도서관, 0원의품격 같은 Expo 앱을 배포하며 반복 확인하던 항목을 자동화한 포트폴리오용 릴리즈 게이트입니다.

## 주요 기능

- Expo 정적 설정(`app.json`) 릴리즈 필수값 검사
- iOS bundle identifier / Android package 누락 감지
- EAS Build production profile, store distribution, update channel 검사
- EAS Update URL이 있을 때 `runtimeVersion` 누락을 blocker로 처리
- EAS Submit profile과 package release script 경고
- CI에서 바로 붙일 수 있는 GitHub Actions 템플릿 제공

## 사용법

```bash
npm install --save-dev github:dayainow/expo-release-harness
npx expo-release-harness --profile production
```

JSON 리포트가 필요하면:

```bash
npx expo-release-harness --profile production --json
```

## 로컬 개발

```bash
npm install
npm test
```

## 출력 예시

```text
Expo Release Harness: Today Library
Profile: production
Result: READY (10 pass, 0 warning, 0 blocker)
```

## 한계

이 하네스는 안전을 위해 `app.config.ts`를 실행하지 않습니다.
동적 Expo 설정을 쓰는 프로젝트는 릴리즈용 `app.json` fixture를 생성해 CI에서 검사하는 방식을 권장합니다.
