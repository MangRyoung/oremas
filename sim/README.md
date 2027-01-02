# 던전 · 스킬 체크 시뮬레이터 (sim/)

망켓몬의 **스킬 체크 난이도 · 패널티 · 제시 횟수**와 **던전 구성**이 어디까지 적절한지 숫자로 보기 위한 도구다.
제작기 파티를 불러와 던전(방 · 체크 · 야생 조우 · 휴식)을 수백 판 자동으로 돌리고, 결과를 `records/` 에 남긴다.
목적은 **「스킬 체크 · 던전 제작 가이드라인」** 을 데이터로 쓰는 것이고, 그 가이드라인대로 만든 스킬 체크 예시와 던전은 이 폴더에서 관리하다가 웹툴로 옮긴다.

> 이 README 와 `records/feedback.md` 만 읽어도 다른 세션(사람이든 Claude 든)이 이어서 작업할 수 있게 써 둔다. 바뀐 결정은 `records/feedback.md` 에 날짜와 함께 적는다.

## 돌리는 법

- 필요한 것: Node 18 이상. 제작기 폴더가 웹툴 폴더 옆에 있어야 한다 (`D:\TRPG\망각\oremas` 와 `D:\TRPG\망각\mangketmon-maker`). 다른 곳이면 `MK_ROOT` 환경 변수로 제작기 폴더를 준다.
- **화면으로 쓰기 (권장)**: `sim\실행.bat` → 브라우저에 http://localhost:8470 이 열린다(Node 가 없으면 설치 페이지를 연다). 탭은 아래 「화면」 절. 던전 · 야생을 고쳐 저장하면 data/ 에 바로 쓴다. 「제작기에서 받기」 단추가 `fetch` 와 같다. `바로가기_만들기.bat` 을 한 번 실행하면 이 폴더와 바탕화면에 주사위 아이콘 바로가기가 생긴다.
- 명령줄 없이: `sim\받기.bat` (제작기 → 스냅샷), `sim\돌리기.bat` (기본 시나리오 → 리포트).
- 명령줄:

```
node bin/sim.js fetch                                    제작기 공유 DB → data/snapshot.json  (Supabase 가 닿는 곳에서만 — 작업 컨테이너는 막혀 있다)
node bin/sim.js list                                     스냅샷의 트레이너 (폴더/이름 · 랭크 · 포켓몬 수 · id)
node bin/sim.js check                                    스킬 체크 성공률 표 (룰북 열지도와 같은 식)
node bin/sim.js battle --party 카이 --wild lab_bossA --n 200 --wn 2 [--log]
node bin/sim.js gendb --n 300 --seed 31 --mix 0.5          야생 DB 생성(오리지널 3 : 올드 1 · 7:2:1 · 검토 루프) → data/wild/db.json + 무리 48 다시 짜기
node bin/sim.js mon --step B --kind 쌍두 --types 물,독 --n 5   오리지널몬 한 줌 미리보기
node bin/sim.js run --scenario data/scenarios/base.json [--n 1000]
node bin/sim.js run --dungeon md4_cave --party 카이,미오,레온 --n 500 --adjust target=2,penScale=0.5 --policy cover=never
node bin/sim.js combos --pool id:a,id:b,… --size 3 --dungeons x,y --n 100 --id 이름   후보 중 n명 조합 전부 × 던전들 (기록 탭에 표)
node bin/sim.js auto --tier normal [--theme 숲] [--seed 42] [--name 이름] [--id 파일id] [--save] [--webtool 1] [--test 200 --party a,b,c]   던전 자동 생성 (가이드라인 기본값 · 검증 루프, docs/던전_자동생성.md)
node bin/sim.js recheck [--dungeon a,b] [--save]           저장된 던전을 검증 조건(시험 일행 20조합 × 3판) 그대로 다시 잰다
node bin/sim.js autocheck [--g 12 --t 20 --n 10]          자동 생성 검증 — 난이도별 승률
node bin/sim.js gen --tier easy|normal|hard --seed 3 [--knobs battles=1,checks=4] [--save]   던전 하나 무작위 생성 (lib/gen.js)
node bin/sim.js calib --tier easy,normal --base 'lv=-5,bossLv=-5' --grid 'battles=0,1,2;checks=3,4' --g 12 --t 20 --n 10   생성기 맞추기 → records/private/calib_*.json
node bin/sim.js report                                   records/*.summary.json → report/index.html · report.md
```

- **시험 일행 (11-02)**: 검증 루프 · `recheck` · `autocheck` · `calib` · `cards` 의 기본 풀은 **세션 노트 「미사그 대학」 캠페인에서 시트 분류가 객원(guest)인 트레이너**(미사그 2체 = 각성체 2체 기준, `lib/party.js` testPool). `fetch` 가 세션 노트 공개 시트(nt_docs)의 분류를 같이 받아 `snapshot.notes` 에 둔다. 객원 정보가 없는 옛 스냅샷이면 예전 풀(무진 NPC 8명). `--pool id:a,id:b,…` 로 바꿀 수 있다.
- **소지품 자동 착용 (11-02)**: 일행 포켓몬의 빈 소지품 칸을 시뮬이 채운다(`lib/autoitem.js` — 배틀 진행 지침 1-6 · 2체 소지품 소켓 · 한 파티에 같은 것 하나). 시트에 든 소지품은 그대로. 끄려면 build 의 `autoItem:false`.
- **은열쇠 덱 (11-02)**: 검증 · `auto --test` · `autocheck` · `recheck` 는 기본으로 은열쇠 기본 덱(`base`)을 켠다. `--cards 0` 이면 카드 없이, `--cards sneak` 처럼 다른 덱.
- `--snap` 을 안 주면 `data/snapshot.json`, 그것도 없으면 `data/sample_snapshot.json` (시험용 트레이너 4명: 카이 · 미오 · 레온 · 단) 을 쓴다.
- 트레이너 고르기: `이름` · `폴더/이름` · `폴더/*` · `id:xxxx`.

## 화면 (12-22 전체 점검 뒤)

| 탭 | 하는 일 |
|---|---|
| 돌리기 | 일행 · 던전 · 조정 · 정책 · 은열쇠 덱을 골라 여러 판. 도는 동안 진행 막대 · 남은 시간 · 중간 결과가 보이고, 「멈추기」를 누르면 거기까지의 결과를 보여 준다(멈춘 것은 기록에 안 남김) |
| 모의전 | 한 짝(트레이너 묶음 대 트레이너 묶음이나 야생 무리)과 총당(고른 사람끼리 전부). 판을 누르면 같은 씨앗으로 그 판의 턴별 로그 |
| 일행 · 던전 · 생성기 · 던전 생성 · 야생 · 특성/체크 DB | 자료를 보고 고치고 새로 뽑는 곳. 저장하지 않은 편집은 탭 이름에 점이 붙고, 버리게 될 때 먼저 묻는다. 야생 무리의 「붙여 보기」는 모의전으로 간다 |
| 기록 · 리포트 | 실험 일지 · 기록 찾기/정렬 · 두 개 넘게 골라 「견주기」 · 그 설정으로 다시 돌리기 |
| 피드백 · 확률표 · 설계도 · 은열쇠 카드풀 | 문서와 표 |

- 「묶음」: 지금 고른 일행을 이름 붙여 두었다가 돌리기 · 모의전에서 다시 부른다. 묶음은 `data/party_groups.private.json`(git 제외)에 남아 어느 브라우저에서나 같고, 돌리기 설정은 이 브라우저에만 남는다(localStorage).
- 「○○ 서브」 단추: 미사그 2체에서 서브 각성체 대신 제작기의 「서브」 포켓몬을 데려간다(누를 때마다 안 바꿈 → 서브 ① → 서브 ②). 묶음에 같이 남고, 명령줄에서는 `--party "id:트레이너+서브 id,…"`.
- 4식 · 6령은 저마다 「2체 기준」에서 고른 것을 던전 단위로 합쳐 쓴다(종류마다 고른 횟수만).
- 모의전 「파티 기준 : 미사그 3체」 = 각성체 2체 + 서브(소지) 1체. 4식 · 6령은 제작기의 2체 몫 + 「3체 기준 (서브)」에서 고른 것(덜 골랐으면 시뮬이 채움), 소지품 소켓은 6체의 절반. 한쪽에 미사그 트레이너가 여럿이면 4식 · 6령을 서로 빌려 쓰고 소켓을 합치며 같은 소지품은 하나만(12-22).
- 「오른쪽 기준」을 고르면 오른쪽만 다른 기준으로 — PC 셋(2+2+2체) 대 NPC 둘(3+3체)처럼 붙일 때
- 던전 탭 「웹툴 방에서 받기」: 방 링크나 방 id 를 넣으면 그 방에 등록된 던전을 모두 `room_<던전 id>.private.json` 으로 받는다(방은 읽기만). 다시 누르면 지금 방 모양으로 갈아 끼운다. 돌린 결과에는 「배틀마다」 표(승률 · 턴 · 빈사 · 나선 포켓몬 · 쓰러뜨린 몫)가 나온다.
- 단축키: Ctrl+Enter 돌리기/붙이기 · Ctrl+S 그 탭 저장 · Esc 창 닫기.
- 「흔들림 ±n%p」 는 그 판 수에서 승률이 우연히 흔들리는 폭(95%)이다. 이보다 작은 차이는 다르다고 읽지 않는다.
- 여러 판은 일꾼 여럿이 나눠 돈다(코어 수에 맞춤, `SIM_JOBS=1` 처럼 줄 수 있다). 씨앗이 같으면 한 줄로 돌린 것과 결과가 같다.
- 화면을 닫아 5분 넘게 아무도 묻지 않는 일은 저절로 멈춘다(「기록에 남기기」를 켠 것은 끝까지).

## 폴더

| 경로 | 내용 |
|---|---|
| `bin/sim.js` | 명령줄 진입점 (`ui` 명령이 화면 서버) |
| `lib/server.js` | 화면 서버(/api). 오래 걸리는 일은 `jobStart` · `job` · `jobStop` 셋으로만 오간다 |
| `lib/jobs.js` · `lib/work.js` | 일 목록(시작 · 진행 묻기 · 멈추기)과 일마다의 내용(던전 여러 판 · 모의전 · 총당 · 무리 시험 · 던전 검증) |
| `lib/runner.js` · `lib/runner_worker.js` | 여러 판을 일꾼(worker_threads)에 나눠 주고 차례대로 모은다. 자료 파일이 바뀌면 일꾼을 새로 띄운다 |
| `lib/battle_stats.js` | 모의전 여러 판 → 승률 · 턴 · 포켓몬마다 준 대미지/쓰러뜨림 |
| `ui/index.html` · `ui/sim_ui.css` | 화면 본체. 새 기능은 여기에 보태지 말고 `ui/*.js` 로 |
| `ui/jobs.js` · `party_box.js` · `subs.js` · `edits.js` · `duel.js` · `compare.js` · `keys.js` · `room_dungeon.js` | 진행 막대 · 묶음과 설정 기억 · 서브 고르기 · 저장 안 한 편집 지키기 · 모의전 탭 · 기록 견주기 · 단축키 · 웹툴 방 던전 받기와 「배틀마다」 표. **본 스크립트보다 먼저 읽히므로 맨 위층에서는 함수만 정의한다**(`$` · `pct` 는 아직 없다) |
| `lib/env.js` | 웹툴 `data/*.js` · `js/engine/*.js` · 제작기 `js/fx/*.js` 를 브라우저 없이 읽는다 (index.html 과 같은 순서) |
| `lib/fetch.js` | Supabase REST 로 제작기 문서를 받아 스냅샷으로 |
| `lib/party.js` | 스냅샷 → 배틀용 파티 (웹툴 `import.js` 의 `party()` 그대로) |
| `lib/skill.js` | 스킬 체크 순수 함수 — 룰북 「스킬 체크」 장 · 웹툴 `skill_ui.js` 와 같은 규칙. `dist()` 로 정확한 확률 |
| `lib/battle.js` · `lib/battle3.js` · `lib/fight.js` · `lib/webtool.js` | **배틀 v3 (10-27 밤)** — 웹툴 배틀 코드(`js/battle_ui.js`)를 화면 없이 불러와 그대로 돈다(등장 · 순서 · 턴 개시/종료 · 4식 6령 · 피격 반응 · 레이드 · 특성 · 소지품 · 포텐셜 · 날씨 · 필드). 공격 창 · HP 창 계산은 `fight.js`, 지시(지침 2절 + 변화기)는 `battle3.js`. 대조표 `docs/지시_로직.md`. `battle_v2.js` = 옛 약식 엔진(야생 DB 생성 검토만) |
| `lib/wild.js` | 야생 무리(`data/wild/<서식지>_<종류>.json`, 항목 = `{db:'w012'}`) → 『와일드』 ×1.25 · 『와일드 보스』 ×1.5 |
| `lib/wilddb.js` · `lib/mongen.js` · `lib/review.js` · `lib/pride.js` | 야생 DB(생성 · 읽기 · 배틀용 빌드) · 오리지널몬 생성기 · 1:1 실전 검토 루프 · 제작기 프라이드 계산 — 규칙은 `docs/야생몬_제작_로직.md` |
| `lib/automove.js` | 기술 자동 구성(4개 이상 · 변화기 1+ · 소켓 상한 · 역할별 · 상성 맥락 가중치) |
| `lib/dungeon.js` | 던전 진행기 — 방 순서대로 체크 · 조우 · 휴식, 일행 상태(HP · 상태 · 지침 · 부상 · 이능 · 묘수 · 돌봄 · 4식6령 차감) 추적 |
| `lib/report.js` | 기록 집계 → HTML · Markdown |
| `lib/gen.js` | 던전 무작위 생성기 — 난이도(쉬움 · 보통 · 어려움) + 손잡이(사전 배틀 · 야생 수 · 레벨 · 휴식 · 체크 수 · 목표치 · 패널티 표 · 경계도). 가이드라인은 `records/feedback.md` 「던전 랜덤 생성 가이드라인」 |
| `lib/ordpool.js` | 던전 단위 4식 · 6령 (고른 것 그대로 합치기 · 패널티 · 휴식) |
| `lib/room_dungeon.js` · `lib/groups.js` | 웹툴 방에 등록된 던전 → 시뮬 던전(야생 · 길 · 필드 효과) · 일행 묶음 파일 |
| `lib/autogen.js` | **던전 자동 생성** — 난이도 하나로 가이드라인대로(generate) · 웹툴 던전 탭 꼴로(toWebtool). 화면 「자동 생성」 탭. 규칙 문서 `docs/던전_자동생성.md` |
| `lib/calib.js` | 생성기 맞추기 — 손잡이 격자마다 던전 g개 × 3인 조합 t개 × n판 → 승률 · 경계도 단계별 승률 |
| `lib/automove.js` | 기술이 빈 포켓몬에게 시험용 표준 기술 |
| `lib/ko.js` | 기록 · 리포트의 한국어 이름표 (조정값 · 정책 · 던전 · 일행 → 읽는 말) |
| `data/dungeons/*.json` | 던전 (방 · 체크 · 조우 · 휴식 · 경로) — **가이드라인에 맞춰 여기서 관리하고 웹툴로 옮긴다** |
| `data/wild/db.json` | **야생 DB** (지금 300체, 씨앗 31 · mix 0.5) — 항목마다 타입 · 종족치 · 특성 · 기술 · 서식지 · 폴더 · 검토 결과 |
| `data/wild/<서식지>_<종류>.json` | 무리 48 (서식지 8 × c2 · c3 · cb · bossB · bossA · bossAB) |
| `data/scenarios/*.json` | 실험 시나리오 (던전 · 일행 · 판 수 · 조정값 · 정책 · 스윕) |
| `data/sample_snapshot.json` | 시험용 파티 4명 (제작기 문서 꼴) |
| `records/*.jsonl` · `*.summary.json` | 판마다 한 줄 기록 · 시나리오 집계 (`name` 이 한국어 이름, `id` 가 파일 이름) |
| `records/feedback.md` | **인수인계 · 결정 · 발견 · 다음 할 일** |
| `records/journal.json` · `records/private/journal.json` | **실험 일지** — 화면 「기록 · 리포트」 맨 위. 항목 종류 실험 · 발견 · 개선안 · 결정 · 할 일, 관련 기록 연결, 비공개 분리. 기록마다 짧은 코멘트는 summary 의 `comment` 칸 |
| `report/index.html` · `report.md` | 리포트 |

## 던전 파일 꼴

```json
{"id":"factory","name":"버려진 발전소","wn":2,
 "rooms":[
  {"id":"gate","t":"entry","name":"정문","check":{"v":4,"label":"정문 안내판을 해독한다","stat":"지시","base":3,"target":10,
      "fit":{"types":["전기"],"moves":[],"abil":[]},"pen":{"fail":{"al":20,"oc":2,"memo":"우왕좌왕했다"}},"gainCrit":{"al":-10}}},
  {"id":"line","t":"battle","name":"조립 라인","enc":{"pack":"factory_pack"}},
  {"id":"safe","t":"safe","name":"휴게실","rest":"breath"},
  {"id":"core","t":"boss","name":"발전기 심부","enc":{"pack":"factory_boss","boss":true}}],
 "path":["gate","line","safe","core"]}
```

- `t` 방 종류는 웹툴 던전 탭과 같다: entry · room · battle · trap · puzzle · treasure · safe · boss.
- `check` (10-29 스킬 체크 v4, `lib/skill.js`): 2d6 + 자질(D0 C1 B2 A3 AA4) + 필드 포켓몬 종족값 랭크(`base` 칸, 0~4) + 적합(`fit` 타입 · 기술 · 특성 · `etcMons`, 최대 +3). `stat` 지시 · 육성 · 통솔 · 능력, `target` 7 쉬움 · 9 보통 · 11 어려움 · 14 매우 어려움(2027-01-03 망령 「난이도 판정 기본적으로 1씩 줄이자」 — 값은 `lib/skill.js` `TIER` 한 곳), `pm` ±, `twice` 1 높은 값 · −1 낮은 값, `noStep` 실패해도 상태 단계 없음. 대성공 = 6·6 또는 목표 +4. 실패 = 트레이너 상태 한 단계(건강 → 부상 → 중상 → 빈사, 커버 가능) + `pen.fail`(`al` 경계도 · `dmg` 분수 · `st` 상태 · `cnt` 턴 · `rk` 랭크 · `oo` 4식 · `oc` 6령 차감 · `memo`). `gainCrit` 대성공 이득. 대가(`pen.cost`)는 없다. 대표 한 명만 굴린다(10-31). 옛 v3 체크(`target` 5 · 7 · 9 · 11 · `step` · `hint`)는 실행 때 `skill.up` 이 v4 로 바꾼다.
- `enc.pack` 은 `data/wild/` 의 무리 id. `boss:true` 면 보스 방으로 센다.
- `enc.trainer` 는 제작기 스냅샷의 트레이너를 야생 무리로(`"id:xxxx"`). `pick:[순번…]` 으로 포켓몬을 고르고, `boss:true` 면 파트너(없으면 첫째)가 『와일드 보스』 ×1.5, 나머지 『와일드』 ×1.25.
- `enc.mix` 는 여러 트레이너의 포켓몬을 섞은 야생 무리: `"mix":[{"trainer":"id:xxxx","pick":[0,1]},…]` 를 순서대로 이어 붙여 앞에서 `n` 체. `boss:true` 면 `bossAt` 번째(기본 0)가 『와일드 보스』 ×1.5, `raid: X` 면 그 보스가 「레이드 배틀 : X」. 보스 방은 조정값 `bossN`(적 수) · `raidX`(X, 0 = 없음) · `raidMode`(barrier · cap)가 파일 값보다 우선한다 — 무진 최종 보스 기본값 4체 · 레이드 2 / 6체 · 레이드 3 (10-27 망령).
- 레이드 배틀: 기본은 웹툴 · 맵툴과 같은 **배리어식**(최대 HP × k/X 자리마다 배리어 — 닿으면 그 피해는 배리어에서 멈추고 깨짐, 그 턴이 끝날 때까지 그 아래로는 더 안 깎임 — 한 턴에 하나만, 12-22 망령). `raidMode: cap` 은 포텐셜 글 그대로 **턴당 상한식**(한 턴에 HP 1/X 넘게 안 깎임). 깨진(상한에 닿은) 턴이 끝나면 「트리거 : 페이즈 체인지」 — 자신의 부정적인 상태 · 능력치 하락 초기화, 나와 있는 적 능력치 상승 초기화. 「레이드 배틀 : 4」 이상의 「3」 배수 턴 추가 행동은 아직 없다.
- 웹툴 방에서 받은 던전(12-22, `lib/room_dungeon.js`): `enc.room` = 방의 야생 시트 그대로(고유 + 미궁 포텐셜 · 「레이드 배틀 : X」는 자동으로 걸림), `field` 던전 필드 효과, `policy` 방의 스킬 체크 설정(커버), `rules` 웹툴 경계도 값. 길은 입구 → 보스 최단 길이고, `opens` = 그 방 체크를 성공하면 다녀오는 방들(방 메모 「성공 시 ○○로 이어지는 통로가 열림」), `side` · `from` = 곁방(조정 `side` 1 일 때만). 방 메모 「실패시 대미지」는 HP 1/4, 「실패시 … 미래예지」는 다음 배틀의 예고 공격으로 읽는다 — 수치는 메모에 없어 시뮬이 정한 것. 이 던전에서는 【동조】도 자리가 바뀔 때마다 보고 「발동한다」로 답한다(웹툴 `syncWatch`).
- 비공개: 파일 이름을 `*.private.json` 으로(화면의 「비공개」 칸). 비공개 트레이너가 일행에 있거나 던전이 비공개면 기록은 `records/private/`, 리포트는 `report/private.html` — 전부 git 제외.
- 기술이 빈 포켓몬은 `lib/automove.js` 가 시험용 표준 기술(자속 + 견제)을 채운다(제작기에 기술이 있으면 그쪽).
- `rest`: breath · short · mid · long. 자동 생성 던전은 `rules`(autogen RULES)가 박혀서 짧은 휴식 = 전원 HP 1/4 · 빈사 HP 1 · 상태 회복 · 파티 4식 1 · 6령 1, 숨돌리기 = 가장 다친 1체 HP 1/4 + 6령 1 (10-28 22시). 규칙 없는 옛 던전은 옛 표(breath HP 1/4 · short HP 1/2 …).
- 자동 생성 던전의 체크 목표(11-02): 던전 난이도 하나가 아니라 보통 9 · 어려움 11 · 매우 어려움 14 를 섞는다(쉬움 던전 6:3:1 · 보통 4:4:2 · 어려움 2:5:3, 빡센 길 · 어려운 길은 한 칸 위 비율). 쉬움 7 체크는 내지 않는다. 매우 어려움은 어느 길로 가도 1개까지(어려움 빡센 길만 2개). 실패 경계도 +10(빡센 길 +20).
- 자동 생성 던전의 지도(11-02): 격자 7×5, 갈림길 2~3(구간 1~3방, 40% 는 2방 더 긴 「돌아가는 길」 = 체크 1 + 숨은 물건 방), 체크 4~6, 곁방 1~3(다른 길 방 옆에도). 어려움은 본길 7방 이상이면 가운데 쉼터 하나 더(`safe2`).
- 방 배틀 경계도(10-31): `enc.alWin` 이기면 · `enc.alLose` 지면(비우면 규칙 — 이기면 일반 +5 · 보스 0, 지면 +10). 웹툴 방의 `aw` · `alo`.
- 자동 생성 던전 저장(`auto --save`, 11-01): 야생 DB · 도감 야생만 쓰면 `data/dungeons/<id>.json`(git 에 올라감), 스냅샷 트레이너가 야생으로 들어가면 `<id>.private.json`.

## 시나리오 파일 꼴

```json
{"id":"target","dungeon":"factory","party":["카이","미오","레온"],"n":500,"seed":1,
 "sweep":{"target":[-2,0,2]},"policy":{"cover":"fail"}}
```

- `adjust`: `target` 목표치 가감 · `penScale` 패널티 대미지 배율 · `checkEvery` 2 면 체크를 하나 걸러 하나만 · `stepAll` 모든 체크 단계 보정 · `wildLv` 야생 레벨 가감 · `wildExtra` 야생 무리에 n 체 더 · `bossN` 보스방 적 수(mix) · `raidX` 레이드 X · `raidMode` barrier | cap.
- `policy`: `who` best(보정 합이 가장 큰 사람) · round, `cover` never · fail(실패를 받침, always 도 같음), `partner` match · any · none, `inou` yes · no (초상 능력).
- (10-29 v4) `adjust` 에 `fieldMax` 필드 포켓몬 수(기본 1 — 웹툴 「필드 포켓몬 수」) · `coverBall` 1 이면 볼 안 동행도 커버 · `crit` 대성공 기준(기본 +4) · `dyingFight` 1 이면 빈사 트레이너도 같은 방 배틀에 나감(옛 방식).
- `variants: [{id, name, adjust, policy}]` 를 주면 짝지은 변형만 돈다(예: 보스방 4체 · 레이드 2 / 6체 · 레이드 3). sweep 보다 우선.
- `sweep` 에 적은 키는 값마다 변형을 만든다 (정책 키 cover · who · partner · inou 는 정책으로, 나머지는 조정으로).

## 약식이라 다루지 않는 것 (해석할 때 주의)

- 배틀(v3): 웹툴이 자동으로 하는 것은 다 된다. 웹툴에서도 손으로 하는 것(【N/시】 손 발동 · 고유 · 메가 · 효과 엔진이 못 읽는 글)은 `docs/지시_로직.md` 「아직 못 하는 것」.
- 스킬 체크(10-29 v4, 룰북 「스킬 체크」 장): 2d6 + 자질 + 필드 포켓몬 종족값 랭크 + 적합(타입 · 기술/특성 · GM 기타 `fit.etcMons`, 최대 +3). 대가 없음. 실패 = 트레이너 상태 한 단계(커버 가능) + 패널티 칸, 대성공 이득은 `gainCrit` 칸(생성기 기본 경계도 −10)만 반영한다. 재시도 · 대결 판정 · RP 동행(통솔 2체)은 던전 시뮬에 없다.
- 야생은 생성기로 만든 야생 DB 다(오리지널 + 제작기 도감 올드 타입). 캠페인 NPC 는 제작기에서 받아 쓴다(`enc.trainer`).
