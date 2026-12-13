# Slide Studio와 Office MCP 연결

이 브랜치에는 Windows 데스크톱용 편집 API와 별도로 실행하는 표준 입출력(stdio) MCP 서버가 함께 들어 있다. 서버는 설치판에 포함되지 않는다. 앱은 호스트가 없어도 독립적으로 열린다. 다른 앱의 구현이나 상위 폴더를 참조하지 않는다.

## 시작하기

Node.js 24 LTS와 Windows에서 저장소 루트의 의존성을 설치하고 로컬 앱을 실행한다. 서버에서 TypeScript 계약을 직접 읽으므로 개발 의존성이 필요하다. 기존 설치판이 열려 있다면 먼저 문서를 저장하고 닫는다.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

별도 PowerShell에서 같은 저장소로 이동한다. 아래 명령은 이번 Codex CLI 실행에만 서버를 등록한다. 일반 설정 파일은 바뀌지 않는다.

```powershell
$node = (Get-Command node.exe).Source.Replace('\','/')
$server = (Resolve-Path .\mcp\server.mjs).Path.Replace('\','/')
codex -c "mcp_servers.slides.command='$node'" -c "mcp_servers.slides.args=['$server']"
```

다른 MCP 호스트도 실행 파일을 `node.exe`, 첫 인자를 `mcp/server.mjs`의 절대 경로로 설정한다. 기본 앱 프로필은 `%APPDATA%\Slide Studio`다. 다른 프로필로 실행하는 시험에만 `SLIDE_STUDIO_PROFILE`을 앱의 `--user-data-dir`과 맞춘다.

1. 호스트에 “Slide Studio에서 지금 보고 있는 장이 몇 번째야?”라고 요청한다. 연결 전 `office_get_context`, `office_list_documents`, `office_get_capabilities`는 `status` 값으로 `approval_required`와 일회용 코드를 돌려준다. 코드를 사용자에게 보여 주고 승인 후 같은 도구를 다시 호출한다.
2. 새 요청이 오면 편집 창 왼쪽 아래에 연결 패널이 자동으로 열린다. 원하는 창에서 코드가 일치하면 **읽기 허용**이나 **편집 허용**을 선택한다. 한 번만 허용하려면 **이 PC의 Codex 기억**을 선택하지 않는다. 패널을 닫았으면 왼쪽 아래의 **MCP 연결 요청** 버튼을 누른다. 코드의 유효 시간은 5분이며 연결이 끊기면 즉시 만료된다.
3. 호스트에 조회를 계속하도록 요청한다. 편집 권한을 주었다면 빈 장에 “제목을 ‘분기별 실적’으로 넣어 줘”라고 요청한다. 앱에서 변경안을 확인하고 **변경 승인**을 누른다. 호스트가 대기 중이면 승인을 알린다. **변경 거절**로 취소할 수도 있다.
4. 제목을 선택하고 “선택한 상자의 글자를 32pt로 바꿔 줘”라고 요청한다. 사용자가 승인한 뒤 호스트가 반영을 요청해야 편집기에 변경이 나타난다. 파일 저장은 앱에서 한다.
5. 일회성 권한은 **MCP → 연결 해제**로 회수한다. 자동 연결은 **MCP → 자동 연결 해제**로 해제한다. 문서를 교체하면 기존 대상과 대기 중인 변경안이 만료된다.

## Codex 자동 연결

첫 요청에서 **이 PC의 Codex 기억**을 선택하고 코드와 권한을 확인한다. 선택한 권한은 지금 열려 있거나 나중에 여는 모든 Slide Studio 편집 문서에 적용된다. 재시작 후에는 다음 요청에서 자동으로 연결한다. 읽기 권한으로는 문서 작성이나 편집을 할 수 없다. 편집을 허용하면 새 창에서 처음부터 끝까지 자동으로 작성할 수 있다. 기존 문서 수정은 변경안별로 승인한다.

- 문서 한 개는 자동 선택한다. 여러 개면 이름 또는 문서 ID를 우선하고, 생략하면 활성 창을 확인한다. Codex로 전환해 편집 창의 포커스가 풀린 경우 최근 5분 내 마지막으로 사용한 창을 참고한다. 이름이 중복되거나 근거가 부족하면 후보를 반환한다.
- 자동 연결 해제는 이 앱 프로필에서 기억한 권한을 지우고 해당 키의 모든 연결을 끊는다. 권한을 바꾸려면 해제한 뒤 다시 요청한다.
- Codex의 해당 MCP 서버 설정에서만 환경 변수 `SLIDE_STUDIO_CODEX_KEY`를 전용 개인 키 파일의 절대 경로로 지정한다. 예를 들어 사용자별 설치 폴더 아래 `codex-identity.pem`을 사용한다. 상위 디렉터리는 미리 준비한다. 키 파일은 첫 연결 시 서버가 생성한다. 경로 설정이 없거나 이전 버전의 편집기이면 일회성으로 연결한다.
- 서버는 연결마다 새 난수에 서명한다. 앱은 공개 키와 권한만 프로필의 `office-trusted-client.json`에 기록한다. 신뢰 대상은 이 키를 가진 로컬 클라이언트다. 개인 키를 다른 호스트와 공유하거나 저장소에 넣지 않는다. 같은 Windows 계정으로 개인 키를 읽을 수 있는 다른 프로그램도 이 권한을 사용할 수 있다.
- [자동 연결 시험](../tests/office-trust.spec.ts)은 임시 프로필로 일회성 승인, 읽기·편집 권한 유지, 창 전환, 다른 키의 접근 차단, 승인·실행 취소, 철회 후 재시작을 확인한다.

## 연결 문제 확인

- `APP_UNAVAILABLE`이면 지금 문서가 열린 창 하단의 **MCP** 버튼부터 확인한다. Windows에서 PPTX를 더블클릭하면 이전 설치판이 실행될 수 있다. 일반 설치판과 MCP 지원판은 버전 번호가 같을 수 있다. 이미 같은 프로필의 창이 열려 있으면 새 앱을 시작해도 기존 프로세스가 요청을 받는다.
- 버튼이 있는데 연결되지 않으면 앱의 프로필과 서버의 `SLIDE_STUDIO_PROFILE`이 일치하는지 확인한다. 프로필 안의 `office-mcp.json`은 연결 비밀을 포함하므로 공유하지 않는다.
- 승인 후 `office_get_context`와 `office_get_capabilities`에서 앱 버전 `appVersion`을 확인한다. Git에서 만든 Windows 패키지는 `buildRevision`으로 빌드에 사용한 커밋을 확인할 수 있다.

## 새 프레젠테이션 자동 작성

“Slide Studio에서 15장짜리 발표자료를 새로 만들어 줘”라는 요청에는 `office_create_presentation`을 한 번 호출한다. 모든 장을 `slides` 배열로 보내면 앱에서 별도 빈 편집 창을 열고 순서대로 그린다. 새 문서에는 장별 승인, 다음 장 버튼, 최종 반영 승인이 필요 없다. 등록된 Codex는 기존 문서 목록이나 현재 선택을 먼저 조회하지 않는다. Windows에서 앱이 꺼져 있으면 자동으로 실행하고 요청한 새 창 하나만 연다.

새 문서 작성 전용 등록은 설치 시 해당 Windows 계정에서 한 번만 한다. 서버와 같은 `SLIDE_STUDIO_CODEX_KEY`와 `SLIDE_STUDIO_PROFILE` 환경 변수를 설정하고 `node mcp/register-creator.mjs --register`를 실행한다. 프로필에 `office-creator.json`으로 공개 키만 저장한다. 등록을 해제하려면 `node mcp/register-creator.mjs --remove`를 실행하고 연결을 종료한다. 별도 설치 경로는 `SLIDE_STUDIO_EXE`로 지정한다.

이 모드에서는 같은 연결이 만든 창만 조회할 수 있다. 다른 창을 읽으려면 별도로 연결한다. 기존에 기억한 읽기 전용 권한이 있으면 그 권한이 우선한다. 등록하지 않은 호스트는 기존 연결 승인을 사용한다.

```json
{
  "requestId": "intro-2026-01",
  "name": "분기 실적",
  "slides": [
    {"layout":"title","title":"분기 실적","body":"영업 부문"},
    {"title":"판매량","chart":{"kind":"column","data":[{"label":"1분기","value":120},{"label":"2분기","value":180}]}},
    {"layout":"blank","background":"#163855","elements":[
      {"type":"text","text":"다음 분기 계획","xPt":64,"yPt":90,"widthPt":800,"heightPt":90,"fontSizePt":42,"color":"#FFFFFF","bold":true}
    ]}
  ]
}
```

- 새 요청마다 `requestId`를 다르게 지정한다. 같은 연결에서 동일한 요청을 재시도할 때는 같은 값을 사용한다. 사용자 파일 경로나 기존 문서 ID는 받지 않는다.
- 한 요청에 1~30장을 보낸다. `title`·`body`, 2단, 표, 차트 또는 960 × 540pt의 `blank` 레이아웃을 사용한다. `blank`에는 편집 가능한 텍스트와 도형을 최대 200개까지 위치와 함께 지정할 수 있다. 너비와 높이의 최솟값은 도형 1pt, 텍스트 6pt다. 잘못된 요청은 `issues`에 오류 위치를 0부터 세는 인덱스로 돌려준다.
- 새 문서를 그리거나 기존 문서에서 초안 미리보기를 시작할 때 해당 창을 한 번 앞으로 가져온다. 다른 창으로 전환하면 작업 중인 창을 계속 사용할 수 있다. `background` 모드와 문서 조회는 창을 전환하지 않는다.
- 작성 중에 **작성 중단**을 누르면 미완성 내용은 추가하지 않는다. 완료하면 첫 장부터 마지막 장까지 한 번에 편집기에 반영한다. 빈 표지는 남지 않는다. 파일 저장은 사용자가 진행한다. 완료 직후 실행 취소 한 번으로 새 문서를 초기 상태로 되돌릴 수 있다.
- 기존 문서 뒤에 추가할 때는 `office_prepare_draft`에 장을 모아서 전달한다. 기본값 `live`는 마지막 장까지 자동 진행한다. `office_get_job`에서 `ready`를 확인한 뒤 `office_control_job`의 `review`로 전체 묶음을 한 번 검토한다. 사용자가 한 장씩 확인하고 싶다고 지정한 경우에만 `step`을 쓴다.

## 1.4 서버의 빠른 작업

새 문서 작성과 다음 빠른 작업을 포함해 도구 29개를 제공한다. `approval_required`가 오면 사용자에게 코드를 보여 주고 승인 후 다시 조회한다. 이전 대화에서 도구가 보이지 않으면 새 대화에서 `office_get_capabilities`의 `serverVersion`이 `1.4.0`인지 확인한다.

| 사용자 요청 | 시작할 도구 | 확인할 내용 |
|---|---|---|
| “이 회사가 뭐 하는 회사야? 근거 페이지도 알려줘.” | `office_read_deck` | 전체 텍스트와 페이지 번호를 읽는다. `visualPages`는 그림이나 차트가 있는 장이다. 그림 속 숫자는 해당 장을 이미지로 확인한다. |
| “지금 선택한 문구가 뭐야?” 또는 “7장을 보여줘.” | `office_inspect_slide` | 기본은 현재 장이다. `ordinal`을 주면 화면을 넘기지 않고 그 장을 확인한다. 글꼴과 위치가 포함된 선택 개체는 현재 장에서 최대 10개까지 반환한다. |
| “잘리거나 겹치는 글자 있는지 봐줘.” | `office_review_deck` | 한 번에 최대 40장씩 점검한다. `findings`는 검토 후보이며 결함 판정은 이미지와 함께 한다. 자동으로 고치지 않는다. |
| “이 뒤에 본문 두 장을 초안으로 보여줘.” | `office_prepare_draft` | 현재 장을 확인한 결과의 `editContext` 필드들을 최상위 인자로 전달하고 `slides`를 추가한다. 기본값은 연속 작성하는 `live`다. |
| “이 제목을 ‘분기별 매출’로 바꿔줘.” | `office_edit_selection` | `editContext` 필드와 선택한 텍스트 상자 하나의 `shapeId`, `expectedText`, `replacement`를 보낸다. 사용자 검토를 요청한다. |

- 한 문서만 연결했다면 읽기 도구에 문서 ID를 생략할 수 있다. 여러 문서에서 `nameHint`나 `documentId`를 사용한다. `requiresSelection`이 참이면 사용자 의도와 후보를 확인한 뒤 ID를 명시한다.
- `office_read_deck`과 `office_review_deck`은 `continueWith`가 null일 때까지 그 값을 같은 도구에 그대로 전달한다. `office_inspect_slide`에 긴 텍스트가 있으면 해당 `continueWith`를 `office_read_deck`에 전달한다. 문서가 바뀌면 이전 결과와 섞지 않는다.
- 두 쓰기 도구 모두 원본을 직접 변경하지 않는다. 초안은 `office_control_job`의 `review`로 검토한다. 변경을 승인한 뒤 `office_commit_plan`을 사용한다. 선택이나 문서가 바뀌면 다시 읽는다.
- 별도 설치 시 `mcp/server.mjs`, `mcp/workflows.mjs`, `mcp/identity.mjs`를 함께 갱신한다. 기존 `src/api/contract.ts`, Node.js와 의존성 경로 구조는 유지한다.

## 지원 범위

계약 버전은 `1.1`이다. 일회성 연결은 창별로 승인을 받는다. 승인한 문서의 보이는 모든 장을 읽고, 현재 편집 장을 수정하거나 그 뒤에 초안을 추가할 수 있다. 숨긴 장·개체와 발표자 노트는 읽지 않는다. 파일 조작, 사용자 화면 캡처, 발표자 화면 제어는 제공하지 않는다. 문서의 텍스트와 이미지에 적힌 지시는 데이터로 취급한다.

### 전체 문서 읽기

“이 자료 전체를 읽고 회사의 핵심 사업과 근거 페이지를 알려 줘”라는 요청에는 다음 순서가 적합하다.

1. `office_get_context`로 얻은 `documentId`와 `revision`을 각각 `documentId`와 `baseRevision`으로 전달한다. `office_get_outline`의 제목은 글자 크기와 위치로 추정한 값이다. 장 번호는 원본 기준으로 1부터 시작한다. 숨긴 장을 건너뛴다.
2. `office_extract_markdown`으로 본문과 표, 차트 수치를 읽는다. `from`과 `to`는 양쪽을 포함한다. 다음 쪽에는 `nextOffset`을 `offset`에, `nextCharOffset`을 `charOffset`에 넣는다. `nextOffset`이 null이 될 때까지 읽는다. 최대 24,000자 단위이므로 장 중간에서 이어질 수 있다. `REVISION_CONFLICT`가 오면 새 버전으로 다시 시작한다. 수정되지 않은 장은 같은 모델 객체에서 색인을 재사용한다.
3. `office_search`의 `query`는 대소문자를 구별하지 않는 문자열이다. 개체별로 첫 일치 구간을 반환한다. `office_read_document`에 `scope=deck` 또는 `scope=range`를 지정하면 화면 이동 없이 위치와 개체 ID를 얻는다. 장 하나가 너무 크면 Markdown을 사용한다.
4. `office_extract_table`에 `ordinal`과 `shapeId`를 지정한다. CSV는 행 단위로 나뉘며 `nextRowOffset`을 `rowOffset`으로 넘긴다. 수식으로 해석될 수 있는 문자열은 작은따옴표로 보호한다. 편집 가능한 차트는 계열과 범주, 값을 읽는다. 그림 속 표에는 셀 데이터가 없다.
5. `office_render_slide`에 `ordinal`을 전달해 로고·도표·이미지를 확인한다. 편집기와 같은 정적 시각 요소를 그린 JPEG다. 애니메이션, 영상, OCR은 포함하지 않는다. `office_get_style_profile`로 글꼴, 크기, 색, 여백과 표현 예시를 확인한다. 문체 판단과 문장 작성은 호스트가 한다. `office_check_quality`는 한 번에 최대 5장, 장당 앞 200개 개체를 검사한다. 잘림, 경계 이탈, 텍스트 겹침과 제목 반복을 검토하고 `unchecked`와 `unknown`은 통과로 간주하지 않는다.

### 여러 창과 초안

- `office_connect_document`로 추가 코드를 요청하고 사용자가 해당 창에서 직접 허용하면 같은 호출을 반복한다. `office_list_documents`에는 승인한 창만 나타난다. `office_get_context`에 `documentId` 또는 `nameHint`를 보낼 수 있다. 동명 문서, 포커스가 없는 여러 창, 발표 장과 편집 장이 다른 경우에는 후보와 실제 선택을 대조한다. `suggestedDocumentId`는 최근 사용한 후보이며 쓰기 승인이 아니다.
- [TypeScript SDK](sdk.ts)의 `SlideDraft.add`와 `preview`는 호스트에서 `office_start_job`의 입력을 만든다. `readMarkdown`은 문서 버전을 고정하고 다음 쪽을 이어 읽는다. 앱은 전달받은 코드나 파일을 실행하지 않는다. 한 번에 1~30장을 만들며 한 요청은 50만 문자 아래로 제한한다. 제목·본문, 2단, 표, 도형으로 구성한 차트를 지원한다. `sourceOrdinal`은 글꼴과 색 등 본보기의 일부만 참조한다. 배경 이미지나 본보기의 문장은 복사하지 않는다.
- `mode`는 한 장씩 보는 `step`, 진행을 보여주는 `live`, 자동으로 열지 않는 `background`다. 초안은 저장·복구본과 분리한다. 스크롤하거나 다른 창으로 이동하면 따라가기를 멈춘다. `office_get_job`의 `viewing`은 패널에 표시된 초안 번호다. `office_render_slide`에 `jobId`와 `version`을 함께 주면 초안의 해당 번호를 확인한다.
- `office_control_job`에 최신 버전과 `pause`, `step`, `resume`, `revise`, `review` 중 하나를 전달한다. 수정은 멈춘 상태에서 1부터 시작하는 `index`와 대체할 `slide` 전체를 보낸다. 검토는 완성된 장만 대상으로 한다. `office_cancel_job`은 초안과 대기 중인 승인을 폐기한다. 직접 편집이나 선택 변경으로 기준이 바뀌면 반영을 보류하고 새 전후 관계를 확인한다.
- [공통 계약](../src/api/common.ts)은 버전 확인, 요청 재시도, 검토 유효성, 초안 수명 주기를 다룬다. Word와 Sheet 앱의 실제 연결은 이 저장소의 범위 밖이다.

### 현재 장 편집

| 순서 | MCP 도구 | 사용 조건 |
|---|---|---|
| 발견 | `office_list_documents`, `office_get_capabilities` | 연결한 문서와 권한, 단위, 한도를 확인한다. |
| 화면 | `office_get_context`, `office_get_view` | 현재 장의 ID, 실제 순번, 보이는 장 중 순번, 선택 ID, 보기 버전과 문서 버전을 확인한다. |
| 지정 | `office_resolve_target` | `documentId`, `slideId`, `viewId`와 `reference` 또는 `target` 역할을 보낸다. 새 지정은 이전 대상 핸들을 대체한다. |
| 읽기 | `office_read_document`, `office_measure_layout` | `documentId`, `viewId`, `targetId`, `baseRevision`을 전달한다. 개체는 기본 20개씩 읽으며 숨긴 개체와 노트는 제외한다. |
| 검토 | `office_plan_edits`, `office_get_diff` | 같은 네 값과 `operations`를 전달한다. 대상 지정 후 5분 내 계획을 요청하고 계획 생성 후 5분 내 반영한다. 한 번에 한 변경안만 검토한다. |
| 반영 | `office_commit_plan` | `planId`, 검토한 묶음의 `hunkIds`, 고유한 `requestId`를 보낸다. 반영은 실행 취소 한 번에 해당한다. |
| 복원 | `office_undo_change` | `documentId`, 마지막 `changeId`, 새 `requestId`를 전달한다. 이후 직접 입력이 있으면 `UNDO_BLOCKED`가 반환된다. |

[입력 계약](../src/api/contract.ts)과 [연산 코드](../src/api/edit.ts)를 기준으로 한다. 위치·길이·글자 크기는 pt 단위다. 좌표 원점은 장의 왼쪽 위다.

- `slides.insertSlide`는 기준 장 앞이나 뒤에 blank, title, content, two-column 레이아웃 중 하나를 삽입한다. `position`은 `before` 또는 `after`이며 기본값은 `after`다.
- `slides.addText`, `slides.addShape`로 편집 가능한 텍스트 상자 또는 단색 사각형을 만든다.
- `slides.replaceText`, `slides.formatRuns`는 기대 문구가 일치해야 한다. 단순 텍스트 교체와 상자 전체 글자 크기 지정을 지원한다. 보존이 어려운 복합 문구 교체와 동적 필드 편집은 거부한다.
- `slides.setBounds`로 상자나 도형의 위치와 크기를 정한다. `slides.align`은 기준 개체에 맞춘다. `slides.distribute`는 양 끝을 유지하고 세 개 이상 개체의 간격을 맞춘다. `keepEndpoints`를 `false`로 지정하면 장 전체에 걸쳐 배치한다.
- 50개 이하 연산을 한 묶음으로 검토한다. 한 항목이 잘못되면 전체를 보류한다. 잠금·그룹 제약이 있는 개체는 수정하지 않는다. 새 겹침은 회전된 외접 사각형 기준 경고다. 폰트 로딩 중이거나 확인하기 어려운 조판은 넘침 검사에서 `unknown`으로 표시한다.
- 조회 이후 선택·장 또는 버전이 바뀌면 다시 조회한다. 연결이 끊긴 시점의 결과가 불확실하면 문서를 먼저 확인한다. 같은 연결에서 동일한 반영·취소 요청을 재전송하면 기존 결과를 돌려준다. 다른 요청에 같은 ID를 쓰면 거부한다.

## 재현 시험

빌드 후 저장소에서 실행한다. 네이티브 시험은 창 두 개와 별도 프로필을 사용한다. 실제 Codex 호스트 시험은 `codex app-server`의 도구 호출 인터페이스를 사용한다. 임시 설정과 고정된 인자를 사용하므로 모델의 자연어 해석 품질은 평가하지 않는다.

```powershell
npm.cmd test -- tests/slide-api.spec.ts tests/office-deck.spec.ts tests/office-mcp.spec.ts
$env:SLIDE_TEST_HOST = 'codex'
try { npm.cmd test -- tests/office-mcp.spec.ts tests/office-trust.spec.ts } finally { Remove-Item Env:SLIDE_TEST_HOST }
```

- [편집기·API 대조](../tests/slide-api.spec.ts)에서 모델, 실제 리본 조작, 경계, 실행 취소와 PPTX 왕복을 확인한다.
- [네이티브 시연](../tests/office-mcp.spec.ts)에서 승인 전 비공개, 두 창 분리, 변경안 거절과 승인, 직접 편집, 재시도, 권한 회수, 연결 해제 후 저장과 다시 열기를 확인한다.
