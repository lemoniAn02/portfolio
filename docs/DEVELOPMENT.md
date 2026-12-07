# 개발 안내

사이트의 파일 구조와 내용을 고치는 방법입니다. 브랜치 · 커밋 · MR 규칙은 [CONVENTIONS.md](CONVENTIONS.md)를 봅니다.

HTML과 CSS, JavaScript 모듈로 구성되며 별도 빌드 없이 실행합니다. 프로젝트 구간의 소품은 각 게임에서 실제로 쓴 에셋을 Unity에서 GLB로 내보낸 것입니다.

## 구조

| 경로 | 내용 |
| --- | --- |
| `index.html` | 소개, 전시 내용, 갤러리와 링크 |
| `src/main.js` | 시작점. 스크롤 · 키보드 입력으로 여정을 움직이고 3D 장면, 전시 화면, 프로젝트 상세를 잇습니다 |
| `src/loader.js` | 첫 화면을 덮는 로딩 장면과 새. 모듈보다 먼저 실행되는 일반 스크립트입니다 |
| `src/data/` | 정거장 순서와 위치(`stations.js`), 프로젝트 상세 문안(`projects.js`) |
| `src/scene/` | three.js 3D 장면 (아래 표) |
| `src/ui/` | 전시 패널 · 트레일 · 핫스팟 · 갤러리(`exhibits.js`), 프로젝트 상세 화면(`detail.js`, 영상이 없을 때의 사진 슬라이드 `reel.js`) |
| `src/lib/` | 공용 수학 함수(`math.js`), 3D 좌표를 화면 좌표로 바꾸는 함수(`screen.js`), 배경 소리(`audio.js`) |
| `src/styles/` | 전시 UI와 반응형 레이아웃(`portfolio.css`), 프로젝트 상세(`detail.css`) |
| `img/` | 전시 갤러리 사진과 로고 (1280px JPEG / PNG), 링크 미리보기 이미지 `og-image.jpg` |
| `img/detail/` | 프로젝트 상세 화면의 사진 |
| `video/` | 프로젝트 상세 히어로에 나오는 영상 포트폴리오 (`roady.mp4` · `kings.mp4` · `noddsay.mp4`, 1080p H.264 mp4, 파일 하나 50MB 이하)와 영상마다 같은 이름으로 둔 첫 장면 사진(`roady.jpg` …) |
| `models/` | 프로젝트 에셋 GLB (`k-*` 킹스퍼레이드, `n-*` 노디세이, `i-*` Immersed 고래) |
| `portfolio.pdf` | 연락처 전시와 README에서 여는 포트폴리오 PDF |
| `docs/` | 개발 안내, 작업 규칙, README에 쓰는 PDF 미리보기 이미지(`docs/img/`) |
| `tools/` | Unity 내보내기 스크립트, GLB 텍스처 축소, 링크 미리보기 이미지 원본 |

외부 의존은 CDN의 three.js(0.160.0)와 Google Fonts뿐입니다.

### 3D 장면 (`src/scene/`)

`valley.js`가 아래 부분을 차례로 만들고, 매 프레임 진행 위치에 맞춰 각 부분을 갱신한 뒤 그립니다.

| 파일 | 내용 |
| --- | --- |
| `valley.js` | 장면 조립과 프레임 렌더 |
| `renderer.js` | 렌더러, 화소 수 제한, 후처리(블룸 · 비네트 · 색 번짐) |
| `camera-rig.js` | 길을 따라가는 카메라, 바다와 물속 시점, 열린 전시 쪽으로 돌아보기 |
| `terrain.js` | 길과 지형, 구간별 지형(강 · 동굴 · 사막 · 설원) |
| `dive.js` | 구간마다 드는 스크롤 양, 바다로 나가고 잠수하는 진행 곡선 |
| `atmosphere.js` | 지형 구간에 따라 바뀌는 안개와 빛 |
| `sky.js`, `shooting-star.js` | 밤하늘과 구름, 별, 달, 별똥별 |
| `river.js` | 강물과 출발점의 뗏목 |
| `props.js` | 소품을 만드는 공용 함수(색 입힌 도형, 인스턴싱, 빛 번짐 스프라이트, 등불) |
| `flora.js` | 땅에 흩어 놓는 나무, 바위, 강가 풀, 사막 소품, 동굴 수정 |
| `glow-points.js` | 꽃, 반딧불, 촛불 |
| `landmarks.js`, `roady-robot.js` | 정거장마다 놓는 소품과 핫스팟 위치, ROADY 순찰 로봇 |
| `gates.js` | 지형 구간 경계의 문 |
| `weather.js`, `fireworks.js` | 눈 · 모래먼지 · 불씨 · 새 떼, 첫 화면의 불꽃놀이 |
| `immersed.js`, `whale.js` | Immersed 바다, 바다 위 뗏목과 고래 |
| `models.js` | GLB 로딩, 캐싱과 배치 |

소품을 흩어 놓는 부분은 시드를 정해 둔 난수(`src/lib/math.js`의 `rnd`) 하나를 차례로 씁니다. 그래서 `valley.js`에서 만드는 순서를 바꾸거나 중간에 난수를 쓰는 코드를 넣으면 그 뒤의 배치가 모두 달라집니다. 새로 난수를 쓰는 부분은 맨 뒤에 붙입니다.

## 실행

```powershell
python -m http.server 8765
```

브라우저에서 `http://localhost:8765` 을 엽니다. `file://` 로 열면 모듈 스크립트가 실행되지 않습니다. 스크립트를 고친 뒤에는 브라우저가 예전 모듈을 캐시에서 불러올 수 있으니 강력 새로고침(`Ctrl+Shift+R`)으로 확인합니다.

3D 렌더링은 창 크기와 화면 픽셀 밀도에 맞춰 조정합니다. 데스크톱은 최대 400만 픽셀, 모바일은 최대 240만 픽셀을 사용합니다.

## 내용 수정

- **정거장 추가**: `src/data/stations.js`에 `{ id, t, label, landmark }`를 추가합니다. `index.html`에는 같은 ID의 `.panel`을 추가하고, `src/scene/landmarks.js`에서 소품을 놓고 `hot(id, x, y, z)`로 핫스팟 위치를 연결합니다. 트레일과 핫스팟 버튼은 자동으로 생성됩니다. 핫스팟 버튼에는 `소품 · 라벨`이 적히고, 프로젝트처럼 다른 문구를 쓰려면 `button`에 `[분야] 이름`을 적습니다. 이웃 정거장이 가까우면 `reach`로 반응 범위를 조정합니다. 물속에서 보이는 정거장은 `underwater: true`를 적습니다.
- **전시 버튼**: 가까운 전시 하나를 표시합니다. 소품과 버튼이 화면 안에 들어오면 소품 근처에, 그 밖에서는 소품이 있는 쪽 화면 가장자리에 화살표와 함께 표시합니다.
- **구간 길이**: 정거장 사이를 지나는 데 드는 스크롤 양은 `src/scene/dive.js`의 `LEGS`에서 구간별로 정합니다.
- **첫 화면 문구**: `index.html`의 `.hero` 안 `h1`(큰 문구)과 `.cap`(직함과 한 줄 소개)을 고칩니다. 링크 미리보기 이미지에도 같은 문구가 들어가므로 함께 바꿉니다.
- **로딩 장면**: 3D가 준비되는 동안 `index.html`의 `#loader`가 화면을 덮습니다. `src/loader.js`가 밤하늘 가운데에 보랏빛 고리를 12시 방향부터 반시계 방향으로 캔버스에 그립니다. 따로 받는 이미지는 없습니다. 고리가 그려진 길이는 받은 3D 모델 비율을 따르고(`main.js`가 `window.loaderProgress`에 0 – 1로 알림), 아직 숫자가 없는 동안에도 천천히 늘어 멈춘 것처럼 보이지 않습니다. 화면 아래에는 낮은 언덕 두 겹이 깔리고, 작은 새가 앞 언덕 능선을 따라 왼쪽에서 오른쪽으로 지나가는데, 지나갈 때마다 통통 튀어 가기, 날아가기, 튀다가 날아오르기, 날아와 내려앉아 튀어 가기 중 하나를 무작위로 고르고 속도·높이·쉬는 빈도도 매번 달라집니다. 로딩 장면은 페이지 HTML에 처음부터 들어 있어서 스크립트를 받는 동안 정적 페이지가 먼저 비치지 않습니다. 준비되면 `main.js`가 `window.openLoader()`를 부르고, 고리가 마저 닫히는 동안 새가 고리 안으로 날아 들어갑니다. 그다음 프로젝트 상세가 열릴 때처럼 고리 자리에서 원이 커지며 첫 화면이 펼쳐지고(같은 빛 테두리 `.portal-rim`, 같은 가속 곡선), 새는 로딩 장면 위 캔버스(`.loader-bird`)에서 그대로 날아가 첫 화면 제목의 B 위에 앉습니다. 앉으면 `index.html` 제목 안의 새 그림(`.perch-bird`)이 대신 보이고, 가끔 고개를 까딱입니다. 여정을 시작하면(진행도 0.006 초과, 휠 한 칸이면 넘음) `main.js`가 `journey` 이벤트로 알리고, 새는 날아올라 작아지고 흐려지며 화면 가운데 먼 곳(카메라 정면 400 앞을 화면에 비춘 점)으로 사라집니다. 첫 화면으로 돌아오면(0.004 미만) 다시 B 위에 서서히 나타납니다. 새가 앉는 자리는 Antonio 글꼴의 B 높이에 맞춘 값이라, 제목 글꼴이나 첫 글자를 바꾸면 `src/styles/portfolio.css`의 `.perch-bird` 위치도 고칩니다. 동작 줄이기 설정에서는 펼침 없이 바로 걷힙니다. 스크립트를 받지 못하거나 3D를 시작하지 못하면 바로 걷어 정적 페이지를 보여 줍니다.
- **연락하기**: 헤더의 `연락하기` 버튼은 길을 이동하지 않고 버튼 아래에 모달(`#contact`)을 엽니다. 모달의 링크는 설원의 집(`#home`) 전시의 `.links`를 그대로 가져오므로, 이메일이나 링크는 `#home` 한 곳에만 추가합니다.
- **링크 미리보기**: 카카오톡 · 슬랙 등에 보이는 제목 · 설명 · 이미지는 `index.html`의 `og:*` 메타 태그에서 정합니다. 이미지는 `img/og-image.jpg`(1200×630)이고, 원본인 `tools/og-image.html`에서 다시 만듭니다([tools/README.md](../tools/README.md)). 배포 주소가 바뀌면 `og:url`과 `og:image`의 절대 주소도 고칩니다.
- **채울 자리**: `<!-- TODO -->` 주석이 있는 곳 — 소개 문안, 이메일 · 이력서, 프로젝트 링크.
- **프로젝트 상세**: 프로젝트 패널의 `프로젝트 자세히보기` 버튼을 누르면 전시물 위치에서 전체 화면 상세가 열립니다(주소 `#noddsay/detail`). 맨 위 히어로에는 패널의 `data-video="video/noddsay.mp4"`에 적은 영상 포트폴리오 전체가 소리 없이 반복 재생되고, 히어로 오른쪽 위의 아이콘 버튼 두 개(일시정지 · 재생, 소리 켜기 · 끄기)로 멈추거나 소리를 켭니다. 영상은 패널이 열릴 때 머리 부분을, 버튼에 포인터가 닿을 때 앞부분을 미리 받아 두어 상세가 열리자마자 재생되고(데이터 절약 모드에서는 미리 받지 않음), 받는 동안에는 영상의 첫 장면 사진이 보입니다. ROADY · 킹스퍼레이드 · 노디세이 세 패널 모두 영상이 들어 있으며, `data-video`가 없는 패널은 갤러리 사진이 슬라이드로 나옵니다. 큰 제목은 `src/data/stations.js`의 `button`(`[분야] 이름`)에서 이름을 가져옵니다.
- **상세 영상 교체**: 영상은 `video/`에 프로젝트 ID와 같은 이름으로 둡니다. GitHub은 100MB가 넘는 파일의 push를 거부하므로 파일 하나가 50MB를 넘지 않게 웹용 H.264 mp4로 압축해서 넣습니다. 아래 설정은 1080p와 원래 소리를 유지하면서 영상 비트레이트를 3.5Mbps로 제한하고(1분 40초 안팎이면 45MB 이하), `+faststart`로 내려받는 도중에도 재생이 시작되게 합니다. 원본 소리가 AAC가 아니면 `-c:a copy` 대신 `-c:a aac -b:a 128k`를 씁니다. 영상을 바꾸면 첫 장면 사진도 같은 이름의 jpg로 다시 뽑습니다(`ffmpeg -i video/noddsay.mp4 -frames:v 1 -q:v 7 -update 1 video/noddsay.jpg`).

  ```powershell
  ffmpeg -i 원본.mp4 -map 0:v:0 -map 0:a:0 -c:v libx264 -preset slow -crf 23 -maxrate 3500k -bufsize 7000k -profile:v high -level 4.1 -pix_fmt yuv420p -c:a copy -map_metadata -1 -movflags +faststart video/noddsay.mp4
  ```
- **상세 내용 고치기**: 히어로 아래 내용은 `src/data/projects.js`에서 가져옵니다. 프로젝트마다 `summary`(히어로 한 줄 소개), `facts`, `overview`(개요와 주요 기능), `results`(성과), `timeline`(배포 일정), `roles`(담당 역할), `architecture`(구조도, 기술 스택, 핵심 기술 선택), `cases`(문제 해결), `feedback`(피드백 반영) 순서로 적습니다. 사진은 `img/detail/`에 넣고 `picture('noddsay-race')`처럼 파일 이름만 적습니다. `projects`에 새 프로젝트를 추가하면 그 패널에도 상세 버튼이 생깁니다.
- **사진**: `img/` 에 넣고 패널의 `.gallery img` 의 `src` 를 바꿉니다. 갤러리는 16:9 로 잘려 보입니다.
- **모델 교체**: [tools/README.md](../tools/README.md) 참고. 내보낸 GLB 는 `models/` 에 두고 `placeModel()` / `scatterModel()` 로 배치합니다.
- **포트폴리오 PDF 교체**: `portfolio.pdf` 를 같은 이름으로 바꿉니다. README의 미리보기는 PDF 1 – 4쪽(`docs/img/pdf-01.jpg` – `pdf-04.jpg`)과 프로젝트 표지 5 · 10 · 14쪽(`pdf-noddsay.jpg` · `pdf-kings.jpg` · `pdf-roady.jpg`)을 1280px JPEG로 뽑은 것이므로, 해당 쪽이 바뀌면 같은 이름으로 다시 뽑습니다. 2쪽(프로필)만은 PDF 그대로가 아니라 이메일과 사진을 뺀 판을 따로 만들어 넣습니다.
