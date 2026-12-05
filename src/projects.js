// What each project's detail page says, section by section. The text follows portfolio.pdf.
// Pictures live in img/detail/ and are cut from the same PDF pages.
const picture = (name) => 'img/detail/' + name + '.jpg';

export const projects = {
  roady: {
    summary: '점자블록 위험 감지부터 지도 확인과 보수 요청까지',
    facts: ['2026.07.06 – 08.10', '6인 팀', '웹 FE · 브랜딩 · UI/UX'],
    overview: {
      headline: '로봇이 찾은 점자블록 파손을 보수 완료까지 잇는 관제 서비스',
      text: '자율주행 로봇과 AI가 파손을 찾고, 관리자가 웹에서 판정과 보수 요청까지 처리하는 AIoT 서비스입니다.',
      features: [
        {
          title: '자율주행 순찰',
          text: '점자블록 라인 트레이싱 · 장애물 감지 시 안전 정지',
          image: picture('roady-patrol'),
        },
        {
          title: 'AI 파손 탐지',
          text: 'Edge AI 후보 탐지 → Server AI 심각도 분석',
          image: picture('roady-detect'),
        },
        {
          title: '관제 · 보수 관리 웹',
          text: '지도 탐지 검토 → 관리자 판정 → 보수 요청·완료',
          image: picture('roady-review'),
          mine: true,
        },
      ],
    },
    results: {
      award: 'SSAFY 공통 프로젝트 우수상 (3등)',
      note: 'AI 학습 · 성능',
      metrics: [
        { value: '3.5만 장', label: '점자블록 학습 데이터' },
        { from: '0.54', value: '0.86', label: '점자블록 Recall' },
      ],
    },
    timeline: {
      title: '서비스 흐름',
      steps: [
        { when: '로봇', title: '순찰 주행', text: '점자블록 라인 트레이싱' },
        { when: 'Edge AI', title: '파손 후보 탐지', text: '같은 후보를 프레임마다 확인' },
        { when: 'MQTT · HTTP', title: '위치 · 이벤트 전송', text: '이미지 · 위치 · 시간 업로드' },
        { when: 'Server AI', title: '정밀 분석', text: '유형 · 심각도 · 우선순위' },
        { when: '관제 웹', title: '관리자 판정', text: '보수 필요 · 불필요 확정', major: true },
        { when: '관제 웹', title: '보수 요청 · 완료', text: '담당자 배정 · 완료 보고', major: true },
      ],
    },
    roles: {
      headline: '로그인부터 보수 완료까지, 관리자가 쓰는 관제 화면 설계·구현',
      items: [
        { title: '로그인 · 인증', text: '브랜드 로그인 화면과 기본 인증 처리', image: picture('roady-login') },
        {
          title: '관제 대시보드',
          text: '탐지·검토·보수·운행 현황과 기간별 추이',
          image: picture('roady-dashboard'),
        },
        {
          title: '지도 기반 탐지 검토',
          text: '읍면동 필터 · 사건 마커 · 목록·상세 연동',
          image: picture('roady-map'),
        },
        {
          title: 'AI 분석 · 관리자 판정',
          text: 'AI 제안값과 관리자 확정값을 나눠 표시',
          image: picture('roady-judge'),
        },
        {
          title: '보수 요청 · 완료 관리',
          text: '담당자 배정 · 요청서·완료 보고서 생성',
          image: picture('roady-repair'),
        },
        { title: 'UX 흐름 설계', text: '탐지 검토·보수 관리 와이어프레임', image: picture('roady-wireframe') },
      ],
      more: [
        { title: '보수 요청서 · 완료 보고서 생성', text: '사건 정보로 채운 요청서와 완료 보고서를 바로 복사해 전달' },
        { title: '담당 관할 지도', text: '로그인한 담당자의 읍면동으로 지도·목록 자동 필터' },
        {
          title: '현업 인터뷰 · 정성조사',
          text: '와이어프레임 공무원 피드백 반영 배치 수정 및 현업 공무원 인터뷰 기반 UX 설계',
        },
        { title: '브랜딩 · 로고', text: 'Roady 로고와 브랜드 컬러 제작' },
        { title: 'UI 스타일 가이드', text: '색상 · 타이포 · 아이콘 · 레이아웃 규칙' },
        { title: 'KRDS 공통 UI', text: '공공 디자인 시스템 · 키보드 접근성' },
        { title: '법령 · 민원 절차 리서치', text: '관리지침 교체 기준 · 민원 처리 흐름 · 정보공개청구' },
      ],
    },
    architecture: {
      headline: '로봇 · AI · 웹을 하나의 관제 흐름으로',
      image: picture('roady-architecture'),
      alt: '로봇(Jetson Orin Nano · ROS 2)이 MQTT와 HTTP로 AWS EC2의 Spring Boot API · Server AI에 탐지를 보내고, 관제 웹(Vue 3)이 REST와 WebSocket으로 받는 구성도',
      stack: [
        { group: 'Frontend', items: ['Vue 3', 'TypeScript', 'Vite', 'Pinia', 'Leaflet', 'Chart.js', 'Vitest'] },
        { group: 'Backend · Infra', items: ['Spring Boot', 'MyBatis', 'MySQL', 'Redis', 'Docker', 'Nginx'] },
        { group: 'AI · Embedded', items: ['Jetson Orin Nano', 'ROS 2', 'YOLO', 'FastAPI', 'MQTT'] },
      ],
      choices: [
        {
          title: 'AI가 확정하지 않는 판정 구조',
          text: '재량이 있는 처분은 완전 자동화할 수 없어(행정기본법 제20조) AI 제안값과 관리자 확정값을 분리',
        },
        {
          title: 'Edge · Server 2단계 AI',
          text: '로봇은 YOLO26n으로 파손 후보만 골라 전송, 서버는 YOLO26s-seg로 유형 · 심각도를 정밀 분석',
        },
      ],
    },
    cases: {
      headline: 'AI 결과는 사람이 확정하고, 지도는 보던 자리 그대로',
      items: [
        {
          tag: '개인',
          title: 'AI 판단과 관리자 판단이 모호하게 보이는 문제',
          before: ['와이어프레임', 'AI 결과 · 관리자 판정이 한 자리에 혼재'],
          after: ['현직 공무원 인터뷰 · 정성조사', 'AI 판독 배지 / 관리자 판정 분리', '판정 모달 · AI 제안값 기본'],
          rows: [
            ['문제', 'AI 결과와 관리자 판정이 같은 자리에 보여 누가 판단했는지 모호'],
            ['원인', 'AI 분석 · 관리자 확인 · 보수 진행을 한 상태값으로 표현'],
            ['해결', '현업 인터뷰로 배치 수정 · AI 판독 배지와 관리자 판정 영역 분리 · 판정 API'],
            ['결과', 'AI가 제안하고 관리자가 확정하는 구조를 화면에서 바로 구분'],
          ],
          extra: {
            title: '인터뷰 후 정한 화면 배치',
            items: [
              '미확인 카드는 ‘AI 판독’ 배지, 확인 카드는 관리자 확정 우선순위',
              '판정 모달은 AI 제안값을 기본값으로 두고 관리자가 수정해 확정',
              '상세 화면에서 AI 분석 결과와 관리자 판정을 별도 영역으로 표시',
              '판정은 AI 분석 완료 건만 · 조건부 UPDATE로 중복 판정 방지',
            ],
          },
          retro:
            '내가 편한 배치와 현업이 믿고 쓰는 배치는 달랐다. 직접 쓰는 사용자 입장에서 설계해야 한다는 걸 항상 명심하자.',
        },
        {
          tag: '개인',
          title: '상세 패널을 열면 선택한 사건이 지도에서 가려지는 문제',
          before: ['사건 선택', '지도 전체 폭 기준 가운데 정렬', '선택한 마커가 패널 뒤에 숨음'],
          after: ['사건 선택', '패널 너비만큼 중심 보정', '보이는 영역 가운데 표시'],
          rows: [
            ['문제', '사건을 선택하면 오른쪽 상세 패널이 지도를 덮어 선택한 마커가 패널 뒤에 숨음'],
            ['원인', '지도는 전체 폭 기준으로 가운데 정렬 · 패널은 지도 위에 겹쳐 뜨는 구조'],
            ['해결', '패널 너비를 지도에 전달 · 화면 좌표에서 절반만큼 중심 보정 · 너비 조절 시 재보정'],
            ['결과', '패널을 열어도 선택한 사건이 보이는 영역 한가운데에 표시'],
          ],
          extra: {
            title: '함께 다듬은 지도 상호작용',
            items: [
              '패널 너비를 드래그·키보드로 조절하면 지도 중심도 다시 계산',
              '지도가 좁을 때는 보정 폭을 제한해 마커가 화면 밖으로 밀리지 않게',
              '자동 갱신 때도 보던 위치와 열린 말풍선 유지',
              '상세 이동은 말풍선 버튼으로 분리해 탐색과 선택을 구분',
            ],
          },
          retro:
            '사건을 골랐는데 정작 그 사건이 상세 패널에 가려 보이지 않았다. 기능이 사용자 눈에 실제로 보이는지까지 확인하자.',
        },
      ],
    },
    feedback: {
      title: '실주행 테스트 피드백 반영',
      sub: '변경사항 · 파손 탐지 모델',
      items: [
        '주행 환경 변화로 탐지 성능 저하 → 데이터 증강',
        '반복 미탐·오탐 파손 후보 → Bounding Box 정밀 검수',
      ],
      metricsTitle: '반복 미탐·오탐 파손 후보 개선 · 정밀 검수 후',
      metrics: [{ from: '33%', value: '93%' }],
    },
  },

  kings: {
    summary: '왕이 도착하기 전에 팀원과 길을 잇는 협동 게임',
    facts: ['2026.08.10 – 10.02', '6인 팀', '팀장 · Unity Client · UI/UX 아트 디렉션'],
    overview: {
      headline: '멈추지 않는 왕의 마차 앞에서, 넷이 함께 길을 잇는 협동 게임',
      text: '함께 의논하고 예상하지 못한 위기에 대응하는 재미를 담은 1~4인 실시간 협동 PC 게임입니다.',
      features: [
        {
          title: '캐고 · 만들고 · 이어라',
          text: '돌·모래를 수레에 넣어 도로를 만들고 마차 앞에 깔아 길을 이음',
          image: picture('kings-road'),
        },
        {
          title: '왕의 기분 · 처형 · 소생',
          text: '왕 기분이 바닥나면 동료 처형, 남은 플레이어가 소생 수레로 구출',
          image: picture('kings-mood'),
        },
        {
          title: '정비소 · 커스터마이징',
          text: '팀 공용 재화로 수레 강화, 캐릭터 꾸미기 상점 UI 구현',
          image: picture('kings-shop'),
          mine: true,
        },
      ],
    },
    results: {
      award: 'SSAFY 특화 프로젝트 우수상 (1등)',
      note: '1차 배포 결과 · 9.17',
      metrics: [
        { value: '177명', label: '참가' },
        { value: '97판', label: '게임' },
      ],
    },
    timeline: {
      title: '배포 일정',
      steps: [
        { when: '9.17', title: '1차 배포', text: '177명 참가 · 97판', major: true },
        { when: '9.23', title: '2차 배포', text: '베타 피드백 반영', major: true },
      ],
    },
    roles: {
      headline: '시작 화면부터 결과까지, 플레이어가 만나는 흐름 설계·구현',
      items: [
        { title: '시작 화면', text: '캐릭터 3D 배경과 메뉴 전환 연출', image: picture('kings-start') },
        { title: '방 만들기 · 참가', text: '6자리 참가 코드 입력과 검증 안내', image: picture('kings-join') },
        { title: '대기방', text: '닉네임 길이 맞춤 이름표 · 준비 상태 · 채팅 배치', image: picture('kings-lobby') },
        { title: '인게임 HUD', text: '왕의 기분 · 팀 재화 · 플레이어 프로필', image: picture('kings-hud') },
        { title: '정비소 · 출발 안내', text: '스테이지 사이 정비 HUD와 출발 상태', image: picture('kings-garage') },
        { title: '1인 플레이 안내서', text: '도우미 명령을 책 형태로 설명', image: picture('kings-guide') },
      ],
      more: [
        { title: '대상 중심 키 안내', text: '조준한 대상에 맞춰 상호작용 키와 아이콘 표시' },
        { title: '처형 · 소생 상태 표시', text: '처형된 프로필 흑백·X, 전멸 시 게임오버' },
        { title: '첫 실행 튜토리얼', text: '시작 인트로와 튜토리얼을 자연스럽게 연결' },
        { title: '아트 디렉션 가이드', text: '브랜드·무드·캐릭터 규칙 정리' },
        { title: 'UI 기준 정리', text: '해상도 기준 · Pretendard TMP 타이포그래피 시스템' },
        { title: '협업 규약', text: 'Unity 씬·스크립트 폴더 규약 문서화' },
        { title: 'KPT 기반 일일회고', text: '팀원 기여를 구체적으로 공유하는 문화 제안' },
        { title: '캐릭터 라인업', text: '동물 캐릭터 6종' },
      ],
    },
    architecture: {
      headline: '게임 데이터는 전용 서버로, 음성은 P2P로',
      image: picture('kings-architecture'),
      alt: '플레이어 네 명이 WebRTC 음성 P2P로 연결되고, WebSocket · Protobuf로 EC2의 Rust 전용 서버(판정) · SQLite · 대시보드와 게임 데이터를 주고받는 구성도',
      compact: true,
      stack: [
        { group: 'Client', items: ['Unity 6', 'C#', 'uGUI', 'TextMeshPro'] },
        { group: 'Network', items: ['Netcode for GameObjects', 'WebRTC', 'Protobuf'] },
        { group: 'Server', items: ['Rust · axum', 'WebSocket', 'AWS EC2'] },
      ],
      choices: [
        {
          title: 'Unity Relay 대신 Rust 전용 서버',
          text: 'SSAFY 내부망에서 Relay(UDP) 연결 실패 → EC2에 TCP WebSocket 서버 직접 구축',
        },
        { title: '연결 방식 선택', text: '같은 LAN은 NGO 직접 연결, 온라인은 EC2 서버 접속' },
      ],
    },
    cases: {
      headline: '방장이 나가도, 테스트를 반복해도 화면과 에셋이 그대로',
      items: [
        {
          tag: '개인',
          title: '세션 종료 후 화면이 검게 남고 메뉴가 잠기는 문제',
          before: ['세션 종료', '씬 HUD 먼저 비활성', '복귀 코루틴 중단 · 검은 화면'],
          after: ['세션 종료', 'Bootstrap 상주 SceneFlowManager', '메인 메뉴 복귀'],
          rows: [
            ['문제', '게임오버 뒤 퇴장·방장 종료 시 화면이 검게 남고, 메뉴가 보여도 버튼이 눌리지 않음'],
            ['원인', '사라지는 HUD가 복귀를 맡음 · 게임오버 정리가 플레이용 커서 잠금 복원 · 해제 중 HUD 전역 재탐색'],
            ['해결', '씬에 남는 관리자가 복귀 담당·중복 요청 병합 · 메뉴 진입 시 커서 해제 · 바인딩한 HUD만 정리'],
            ['결과', '실제 2인 실행 11개 시나리오 통과 · 자동 검사 19개 통과'],
          ],
          extra: {
            title: '검증한 시나리오',
            items: [
              '게임오버 후 참가자 퇴장 → 메인 메뉴 복귀와 실제 클릭',
              '호스트 대기방 복귀 → 참가자 재입장 → 2인 재시작',
              '게임오버 재도전 시 두 화면 모두 게임 재개',
              '호스트 종료 후 참가자에게 종료 사유 표시 · 메뉴 조작',
            ],
          },
          retro:
            '방장이 나가면 화면이 검게 남았다. 곧 사라질 HUD에게 ‘돌아가기’를 맡긴 탓이었고, 이제는 끝까지 남는 쪽에 책임을 준다.',
        },
        {
          tag: '개인',
          title: '테스트만 해도 폰트 에셋 변경이 쌓이는 문제',
          before: ['플레이 중 한글 닉네임', '동적 폰트에 글리프 기록', '에셋 변경 누적'],
          after: ['플레이 전 스냅숏', '종료 시 복원 · ClearDirty', '저장 목록 제외'],
          rows: [
            ['문제', 'Pretendard·UhBee 동적 TMP 폰트에 플레이 중 새 글리프가 기록돼 Git 변경으로 쌓임'],
            ['원인', '파일만 되돌리는 가드로는 메모리의 dirty 상태가 남아 이후 저장 때 다시 디스크로 기록'],
            ['해결', '플레이 전 깨끗한 폰트만 보관·복원 · 저장 직전 제외 · MPPM과 비정상 종료 뒤 정리까지 대응'],
            ['결과', '기능 커밋 4건에 섞이던 폰트 에셋 변경 약 24만 줄 → 수정 후 0건'],
          ],
          extra: {
            title: '보완한 경계 상황',
            items: [
              '작업 중이라 변경된 폰트는 보관 대상에서 제외해 편집 내용 보존',
              '렌더링 경로는 손대지 않아 화면 결과 동일',
              '멀티플레이 테스트 창(MPPM)에서도 같은 가드 유지',
              '플레이 중 에디터가 비정상 종료되면 남은 스냅숏 정리',
            ],
          },
          retro:
            '파일만 되돌리면 끝날 줄 알았는데, 메모리에 남은 변경이 저장할 때 다시 쓰였다. 이제는 파일보다 상태가 어디 남는지부터 본다.',
        },
      ],
    },
    feedback: {
      title: '베타테스트 피드백 반영',
      sub: '변경사항 · 2차 배포(9.23)',
      items: ['처형 시스템 불쾌함 개선', '대쉬 조작감 개선', '재료 채집 이펙트 추가', '1인 플레이 봇 추가'],
      metricsTitle: '1인 플레이 클리어율 · 1차(9.17) → 2차(9.23)',
      metrics: [
        { from: '12', value: '47%', label: '스테이지 1' },
        { from: '12', value: '30%', label: '스테이지 2' },
        { from: '0', value: '25%', label: '스테이지 3' },
      ],
    },
    links: [{ label: '다운로드 페이지 ↗', href: 'https://j15a603.p.ssafy.io/' }],
  },

  noddsay: {
    summary: '몸으로 노를 젓고 박자를 맞추면 배가 빨라지는 2대2 모션 레이싱',
    facts: ['2026.10.06 – 12.01', '6인 팀', 'Unity Client · Level 디자인'],
    overview: {
      headline: '컨트롤러 없이, 카메라 한 대로 넷이 함께하는 레이싱',
      text: '모여도 각자 스마트폰만 보는 가족·친구에서 출발했습니다. 카메라 한 대로 4명의 동작을 읽어 2대2로 노를 젓는 게임입니다.',
      features: [
        {
          title: '카메라 1대로 4인 모션 인식',
          text: '4분할·13% 중첩으로 네 사람의 관절 동시 추적',
          image: picture('noddsay-motion'),
        },
        {
          title: '2대2 노 젓기 레이싱',
          text: '박자를 맞추면 가속 · 3개 맵 중 강 맵 레벨 디자인',
          image: picture('noddsay-race'),
          mine: true,
        },
        {
          title: '선택부터 결과까지의 화면 흐름',
          text: '선택 → 튜토리얼 → 경기 HUD → 결과 화면 UI 구현',
          image: picture('noddsay-mapselect'),
          mine: true,
        },
      ],
    },
    results: {
      award: 'SSAFY 자율 프로젝트 우수상 (2등)',
      note: '오프라인 베타 3일',
      metrics: [
        { value: '52명', label: '설문 응답' },
        { value: '33판', label: '완주' },
        { value: '10,525회', label: '노 젓기' },
      ],
    },
    timeline: {
      title: '배포 일정',
      steps: [
        { when: '11.09', tag: 'v1.0', title: '1차 배포', text: '첫 공개', major: true },
        { when: '11.10–12', title: '오프라인 베타', text: '33판 · 설문 52명' },
        { when: '11.13', tag: 'v2.0', title: '2차 배포', text: '가드레일·동작 안내 개선', major: true },
        { when: '11.16–20', tag: 'v2.1–2.5', title: '추가 개선', text: '인식·플레이 안정화' },
        { when: '11.19–21', title: '크리스마스 맵', text: '맵 선택 카드 · 서버 맵 목록 등록' },
        { when: '11.23', tag: 'v3.0', title: '3차 배포', text: '정식 버전', major: true },
      ],
    },
    roles: {
      headline: '레벨부터 화면 흐름까지, 플레이어가 보는 화면 설계·구현',
      items: [
        {
          title: '강 맵 레벨 디자인 · 포세이돈의 물장난',
          text: '급류·폭포·동굴 코스와 통나무·악어 장애물 등 배치',
          image: picture('noddsay-level'),
        },
        { title: '캐릭터 선택', text: '네 자리에서 8종 캐릭터 선택', image: picture('noddsay-character') },
        { title: '맵 선택', text: '강·사막·설원 섬을 3D로 미리 보기', image: picture('noddsay-mapselect') },
        { title: '튜토리얼', text: '화면 확대, 자동 진행·건너뛰기', image: picture('noddsay-tutorial') },
        { title: '경기 HUD', text: 'SOS·10단계 콤보, 역방향 입력 경고', image: picture('noddsay-hud') },
      ],
      more: [
        { title: '2팀 분할 화면 렌더링 분리', text: '조명·아이템 표시 팀 카메라별 분리' },
        { title: '본선 발표 · 학습 영상 촬영', text: '최종 발표, 노 젓기 학습 데이터 촬영' },
        { title: 'Git · Jira 협업 규칙 설계', text: 'Git Flow · MR 템플릿 · 커밋 훅으로 이슈 자동 연결' },
      ],
    },
    architecture: {
      headline: '몸의 움직임이 화면 속 노가 되기까지',
      image: picture('noddsay-architecture'),
      alt: '웹캠 한 대의 영상을 Unity 안의 AI 비전(BlazePose · FER+)이 동작 신호로 바꿔 Unity 6 게임에 전달하고, 게임은 HTTPS REST로 AWS EC2의 Nginx · Spring Boot API · PostgreSQL과 통신하는 구성도',
      stack: [
        { group: 'Client', items: ['Unity 6', 'C#', 'URP', 'uGUI', 'TextMeshPro'] },
        { group: 'AI', items: ['MediaPipe BlazePose', 'Random Forest', 'FER+'] },
        { group: 'BE · Infra', items: ['Spring Boot', 'PostgreSQL', 'Docker', 'Nginx', 'Jenkins', 'AWS EC2'] },
      ],
      choices: [
        {
          title: 'YOLO-Pose 대신 BlazePose',
          text: 'x·y·z 좌표로 노 젓기 앞뒤 움직임 판별 · 소스 공개 의무 없음 · 자체 비교 초당 25장 (YOLO-Pose 18장)',
        },
        {
          title: '다인 탐지 모델 대신 화면 4분할',
          text: '1인 탐지 한계를 13% 중첩으로 보완 · 4명 인식률 100%',
        },
      ],
    },
    cases: {
      headline: '나눠 보는 화면도, 뒤에 선 사람도 경기를 흐리지 않게',
      items: [
        {
          tag: '팀',
          title: '숙이기 동작 중 추적이 뒷사람으로 넘어가는 문제',
          image: picture('noddsay-case-tracking'),
          caption: '왼쪽: 뒷사람으로 넘어감 / 오른쪽: 숙임 감지로 추적 유지',
          rows: [
            ['문제', '플레이어가 숙이면 추적이 뒤에 선 사람으로 넘어가 숙이기 판정 실패'],
            [
              '원인',
              '모델이 가장 사람다운 대상을 골라, 숙인 플레이어보다 서 있는 뒷사람 점수가 높음 · 옷 색 재식별로는 비슷한 옷 구분 불가',
            ],
            ['해결', '숙임 조기 감지 → 숙이는 동안 분석 영역 고정 → 위쪽 37.5% 마스킹'],
            ['결과', '뒷사람이 서 있을 때 인식률 52% → 96% (+44%p)'],
          ],
          retro:
            '숙이면 모델에겐 뒤에 선 사람이 더 ‘사람’처럼 보였다. 모델보다 볼 영역을 정해 주는 게 답이었다.',
        },
        {
          tag: '개인',
          title: '분할 화면에서 한 팀의 상태가 상대 화면에 섞이는 문제',
          image: picture('noddsay-case-split'),
          rows: [
            ['문제', '공유 상태인 조명·아이템 표시 때문에 한 팀의 변화가 상대 화면에도 반영됨'],
            ['원인', '렌더 설정을 메인 카메라 기준의 상태 하나로만 관리'],
            ['해결', 'URP 렌더 훅에서 그리기 직전 팀 기준 상태 적용 후 복원 · 판정은 공유'],
            ['결과', '동굴 분위기·아이템 표시 카메라별 독립 · 회귀 검사 24개 통과'],
          ],
          retro:
            '카메라 하나에 맞춘 조명 · 아이템 표시가 상대 화면으로 샜다. 상태는 카메라마다 따로 둬야 했다.',
        },
      ],
    },
    feedback: {
      title: '베타테스트 피드백 반영',
      sub: '변경사항 · v2.0.0',
      items: [
        '가드레일·방향 화살표로 코스 안내',
        '작은 문구 대신 큰 동작 그림·경고 배너',
        '팀 탈출 X 판정 시간 2초 → 4초',
        '노 저으며 원하는 순간 아이템 사용',
        '결승선 막힘 해소 · 두 팀 모두 완주 기록',
        '경기 중에도 같은 플레이어 계속 추적',
        '시작 화면과 결과에 맵별 랭킹 추가',
        '카메라가 가까운 플레이어부터 인식',
      ],
      image: picture('noddsay-feedback'),
      caption: '가드레일과 동작 안내의 개선 전 · 후',
    },
  },
};
