# 양유정 포트폴리오

밤의 로우폴리 계곡을 따라 소개 · 수상 · 기술 · 프로젝트(ROADY, 킹스퍼레이드, Immersed, 노디세이) · 연락처 전시를 만나는 탐험형 포트폴리오입니다. 사막을 지나면 달빛 바다에서 고래를 만나고, 뗏목을 타고 건너면 노디세이 설원이 이어집니다.
HTML과 CSS, JavaScript 모듈로 구성되며 별도 빌드 없이 실행합니다. 프로젝트 구간의 소품은 각 게임에서 실제로 쓴 에셋을 Unity에서 GLB로 내보낸 것입니다.

## 구조

| 경로 | 내용 |
| --- | --- |
| `index.html` | 소개, 전시 내용, 갤러리와 링크 |
| `src/stations.js` | 정거장 순서, 진행 위치, 트레일과 핫스팟 라벨 |
| `src/main.js`, `src/exhibits.js` | 주행 입력, 전시 패널, 트레일과 갤러리 |
| `src/valley.js`, `src/terrain.js` | three.js 씬, 지형, 소품, 카메라와 후처리 |
| `src/dive.js`, `src/immersed.js`, `src/whale.js` | Immersed 바다, 카메라 경로, 뗏목 주행과 고래 |
| `src/models.js` | GLB 로딩, 캐싱과 배치 |
| `src/portfolio.css` | 전시 UI, 반응형 레이아웃과 기본 페이지 스타일 |
| `img/` | 전시 갤러리 사진과 로고 (1280px JPEG / PNG) |
| `models/` | 프로젝트 에셋 GLB (`k-*` 킹스퍼레이드, `n-*` 노디세이, `i-*` Immersed 고래) |
| `tools/` | Unity 내보내기 스크립트, GLB 텍스처 축소, 아티팩트 빌드 |

외부 의존은 CDN의 three.js(0.160.0)와 Google Fonts뿐입니다.

## 실행

```powershell
python -m http.server 8765
```

브라우저에서 `http://localhost:8765` 을 엽니다. `file://` 로 열면 모듈 스크립트가 실행되지 않습니다.

3D 렌더링은 창 크기와 화면 픽셀 밀도에 맞춰 조정합니다. 데스크톱은 최대 400만 픽셀, 모바일은 최대 240만 픽셀을 사용합니다.

## 내용 수정

- **정거장 추가**: `src/stations.js`에 `{ id, t, label, landmark }`를 추가합니다. `index.html`에는 같은 ID의 `.panel[data-station]`을 추가하고, `src/valley.js`에서 `hot(id, x, y, z)`로 소품 위치를 연결합니다. 트레일과 핫스팟 버튼은 자동으로 생성됩니다. 이웃 정거장이 가까우면 `reach`로 반응 범위를 조정합니다.
- **전시 버튼**: 가까운 전시 하나를 표시합니다. 소품과 버튼이 화면 안에 들어오면 소품 근처에, 그 밖에서는 소품이 있는 쪽 화면 가장자리에 화살표와 함께 표시합니다.
- **구간 길이**: 정거장 사이를 지나는 데 드는 스크롤 양은 `src/dive.js`의 `LEGS`에서 구간별로 정합니다.
- **채울 자리**: `<!-- TODO -->` 주석이 있는 곳 — 소개 문안, 이메일 · 이력서, 프로젝트 링크.
- **사진**: `img/` 에 넣고 패널의 `.gallery img` 의 `src` 를 바꿉니다. 갤러리는 16:9 로 잘려 보입니다.
- **모델 교체**: `tools/README.md` 참고. 내보낸 GLB 는 `models/` 에 두고 `placeModel()` / `scatterModel()` 로 배치합니다.

## 작업 규칙

### 브랜치 (git-flow)

| 브랜치 | 역할 |
| --- | --- |
| `master` | 배포본. `develop` 에서만 머지하고 `vX.Y.Z` 태그를 답니다. (git-flow 원래 이름을 씁니다) |
| `develop` | 통합 브랜치. 모든 feature 브랜치의 MR 대상입니다. |
| `feature/<영역>-<주제>` | `develop` 에서 분기. 전시 하나 또는 주제 하나가 브랜치 하나입니다. |
| `fix/<주제>` | 버그 수정. `develop` 으로 MR. |
| `hotfix/<주제>` | 배포본 긴급 수정. `master` 에서 분기해 `master` 와 `develop` 양쪽에 머지. |

영역 이름: `intro` `awards` `skills` `roady` `kings` `noddsay` `home` `scene` `ui` `tools`

```text
feature/intro-about        자기소개 문안·사진
feature/awards             수상 내역
feature/project-roady      ROADY 전시
feature/project-kings      킹스퍼레이드 전시
feature/project-noddsay    노디세이 전시
feature/scene-snow-light   설원 조명 조정 같은 씬 작업
```

```powershell
git switch develop
git switch -c feature/project-roady
# ... 작업, 커밋 ...
git push -u origin feature/project-roady
# MR: feature/project-roady → develop
```

### 커밋 메시지

```text
type(scope): 한글 요약        ← 50자 안팎, 끝에 마침표 없음

본문(선택): 무엇을 왜 바꿨는지. 이슈가 있으면 (#12)
```

- `type`: `feat` 새 기능 · `fix` 버그 · `content` 문안 · 사진 · 링크 · `style` 보이는 것만 · `refactor` 구조 · `chore` 도구 · 설정 · `docs` 문서
- `scope`: 위의 영역 이름
- 예: `content(awards): 자율 프로젝트 수상명 입력`, `feat(scene): 설원 눈 내림 추가`, `fix(ui): 모달 바깥 클릭으로 닫기`
- 커밋 작성자는 본인 Git 계정만 기록합니다. 커밋과 MR, 태그에는 작업 내용과 관련된 정보만 씁니다.

### MR / PR

- `develop ← feature/*` 를 `--no-ff` 로 머지해 브랜치 기록을 남기고, 머지 뒤 feature 브랜치는 지웁니다.
- 제목은 커밋 형식과 같게, 본문은 `.github/PULL_REQUEST_TEMPLATE.md` 를 따릅니다.
- 올리기 전 셀프 체크: 로컬 서버에서 데스크톱(1280) 과 폰(375) 폭 확인, 콘솔 에러 없음, 남은 TODO 표시.
- 릴리스: `develop → master` 머지 후 `git tag v0.2.0` 처럼 태그.
