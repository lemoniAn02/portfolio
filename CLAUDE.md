# CLAUDE.md

이 저장소에서 작업할 때 먼저 읽는 안내입니다.

## 작업 규칙

브랜치 · 커밋 · MR은 반드시 [docs/CONVENTIONS.md](docs/CONVENTIONS.md)를 따릅니다. 작업을 시작하기 전에 이 문서를 읽습니다.

- 브랜치는 `develop`에서 분기하고 `feature/<영역>-<주제>`, `fix/<주제>`처럼 컨벤션의 이름을 씁니다. 세션이나 도구가 `claude/...` 같은 다른 이름을 정해 주더라도 컨벤션 이름을 씁니다.
- 커밋 메시지는 `type(scope): 한글 요약` 형식이고, 작업 내용과 관련된 정보만 적습니다. `Co-Authored-By` 같은 꼬리말은 붙이지 않습니다.
- MR 본문은 `.github/PULL_REQUEST_TEMPLATE.md`를 따릅니다.

## 사이트 구조와 내용 수정

파일 구조, 실행 방법, 내용 고치는 위치는 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)를 봅니다.

## 문구

사이트에 들어가는 한국어 문구는 사람이 직접 쓴 것처럼 담백하게 씁니다. "~하거나 ~하다면"처럼 경우를 늘어놓는 말투와 꾸밈이 많은 표현은 피합니다.
