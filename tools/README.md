# tools

## Unity 에셋 → GLB (`unity/PortfolioGlbExport.cs`)

Unity 프로젝트의 프리팹 · 모델을 GLB 로 내보내는 임시 에디터 스크립트입니다. 메시를 루트 공간에 구워 넣고, Unity 왼손 좌표를 glTF 오른손 좌표로 바꾸고, 머티리얼 색과 메인 텍스처(PNG), 정점 색을 담습니다.

1. 대상 프로젝트에 `Assets/PortfolioGlbExportTmp/Editor/PortfolioGlbExport.cs` 로 복사합니다. (끝나면 폴더와 `.meta` 를 지우고, Unity 가 바꾼 `ProjectSettings/EditorBuildSettings.asset` 은 `git checkout` 으로 되돌립니다.)
2. 작업 목록 파일을 만듭니다. 한 줄에 하나:

   ```text
   에셋경로|출력이름
   에셋경로|출력이름|mat=*:머티리얼경로            # 모든 렌더러에 그 .mat 적용 (노드이름정규식:경로 도 가능, ; 로 여러 개)
   에셋경로|출력이름|클립경로|초                    # 스킨 메시를 그 애니메이션 시점 포즈로 구워 내보내기
   ```

   예시는 `unity/kings-jobs*.txt`, `unity/noddsay-jobs*.txt`.
3. 에디터를 닫은 상태에서 배치 모드로 실행합니다.

   ```powershell
   $env:PORTFOLIO_GLB_JOBS = "C:\path\jobs.txt"
   $env:PORTFOLIO_GLB_OUT  = "C:\DEV\portfolio\models"
   $env:PORTFOLIO_GLB_SKIP = "Char0"          # 메시 에셋 경로에 이 글자가 들어간 렌더러는 건너뜀 (쉼표로 여러 개)
   & "C:\Program Files\Unity\Hub\Editor\<버전>\Editor\Unity.exe" -batchmode -projectPath <프로젝트> -executeMethod PortfolioGlbExport.Run -logFile export.log -quit
   ```

   결과와 삼각형 수는 출력 폴더의 `_report.txt` 에 적힙니다.

주의: FBX 임포트 배율이 메시에 들어 있지 않은 경우가 많아 크기가 제각각입니다(나무 0.04, 캐릭터 100). `placeModel()` 의 `scale` 로 맞춥니다.

## `glbshrink.py`

```powershell
python tools/glbshrink.py models 512
```

GLB 안의 PNG 텍스처를 최대 512px JPEG(알파가 있으면 PNG) 로 바꿔 파일을 줄입니다.

## `glbinfo.py`

```powershell
python tools/glbinfo.py models
```

각 GLB 의 크기, 삼각형 수, 노드 이름, 경계 상자를 출력합니다. 배치할 때 `scale` 을 정하는 데 씁니다.

## 바다 고래 모델

`models/i-humpback.glb`는 Innerscene의 혹등고래 모델(CC0)입니다. 이 포트폴리오에 맞게 텍스처를 최대 768px로 줄였고, 수영할 때 꼬리가 움직이도록 셰이더에서 변형합니다. [원본 모델과 라이선스](https://www.innerscene.com/tools/library/3d-parts/humpback-whale-f5dfba16)

## 링크 미리보기 이미지 (`og-image.html`)

카카오톡 · 슬랙 등에 링크를 붙였을 때 보이는 `img/og-image.jpg`(1200×630)의 원본입니다. 계곡 → 와이어 협곡 → 사막 → 달빛 바다 → 설원의 집으로 이어지는 여정을 SVG로 그린 컨셉 이미지이고, 문구는 파일 안 `.title`에서 고칩니다.

로컬 서버를 켠 채 Chrome 헤드리스로 캡처한 뒤 JPEG로 저장합니다.

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless --window-size=1200,630 --virtual-time-budget=5000 --screenshot=og-image.png http://localhost:8765/tools/og-image.html
```

배포 뒤에도 메신저는 예전 이미지를 한동안 기억합니다. 카카오톡은 [공유 디버거](https://developers.kakao.com/tool/debugger/sharing)에서 캐시를 지웁니다.

## `build_artifact.py`

```powershell
python tools/build_artifact.py
```

`dist/artifact.html` 에 스타일과 로컬 모듈을 인라인으로 묶은 임베드용 HTML 조각을 만듭니다. 실행 환경에서 Blob 모듈과 CDN 모듈을 허용해야 합니다. 사진은 `img/` 에, GLB 바이트는 `.wasm` 확장자로 바꾼 이름으로 `models/` 에 함께 올립니다.
