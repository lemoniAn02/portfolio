# 작업 규칙

브랜치, 커밋 메시지, MR 규칙입니다. 사이트 구조와 내용 수정 방법은 [DEVELOPMENT.md](DEVELOPMENT.md)를 봅니다.

## 브랜치 (git-flow)

| 브랜치 | 역할 |
| --- | --- |
| `master` | 배포본. `develop` 에서만 머지하고 `vX.Y.Z` 태그를 답니다. (git-flow 원래 이름을 씁니다) |
| `develop` | 통합 브랜치. 모든 feature 브랜치의 MR 대상입니다. |
| `feature/<영역>-<주제>` | `develop` 에서 분기. 전시 하나 또는 주제 하나가 브랜치 하나입니다. |
| `fix/<주제>` | 버그 수정. `develop` 으로 MR. |
| `hotfix/<주제>` | 배포본 긴급 수정. `master` 에서 분기해 `master` 와 `develop` 양쪽에 머지. |

영역 이름: `intro` `awards` `skills` `roady` `kings` `noddsay` `home` `scene` `ui` `tools` `docs`

```text
feature/intro-about        자기소개 문안·사진
feature/awards             수상 내역
feature/project-roady      ROADY 전시
feature/project-kings      킹스퍼레이드 전시
feature/project-noddsay    노디세이 전시
feature/scene-snow-light   설원 조명 조정 같은 씬 작업
feature/docs-readme        README 와 docs 문서
```

```powershell
git switch develop
git switch -c feature/project-roady
# ... 작업, 커밋 ...
git push -u origin feature/project-roady
# MR: feature/project-roady → develop
```

## 커밋 메시지

```text
type(scope): 한글 요약        ← 50자 안팎, 끝에 마침표 없음

본문(선택): 무엇을 왜 바꿨는지. 이슈가 있으면 (#12)
```

- `type`: `feat` 새 기능 · `fix` 버그 · `content` 문안 · 사진 · 링크 · `style` 보이는 것만 · `refactor` 구조 · `chore` 도구 · 설정 · `docs` 문서
- `scope`: 위의 영역 이름
- 예: `content(awards): 자율 프로젝트 수상명 입력`, `feat(scene): 설원 눈 내림 추가`, `fix(ui): 모달 바깥 클릭으로 닫기`, `docs(docs): 작업 규칙을 docs 로 분리`
- 커밋 작성자는 본인 Git 계정만 기록합니다. 커밋과 MR, 태그에는 작업 내용과 관련된 정보만 씁니다.

## MR / PR

- `develop ← feature/*` 를 `--no-ff` 로 머지해 브랜치 기록을 남기고, 머지 뒤 feature 브랜치는 지웁니다.
- 제목은 커밋 형식과 같게, 본문은 `.github/PULL_REQUEST_TEMPLATE.md` 를 따릅니다.
- 올리기 전 셀프 체크: 로컬 서버에서 데스크톱(1280) 과 폰(375) 폭 확인, 콘솔 에러 없음, 남은 TODO 표시.
- 릴리스: `develop → master` 머지 후 `git tag v0.2.0` 처럼 태그.
