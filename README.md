# VETERAN CLUB (레이븐2 길드 콘솔) — 인수인계 문서

레이븐2 길드 운영용 웹 콘솔입니다. 길드원 관리, 출석 현황, 분배/정산, 낙찰 통계,
명예의 전당 등을 관리합니다.

- **운영 주소:** https://veteran-club-two.vercel.app/login
- **GitHub 저장소:** https://github.com/changmin0316-hub/veteran-club
- **운영 브랜치:** `main` (main에 푸시하면 Vercel이 자동 배포)

> 이 문서는 새 담당자가 소스를 받아 수정·실행·배포까지 할 수 있도록 작성되었습니다.
> **실제 비밀번호·API 키·운영 회원 데이터는 이 문서와 저장소에 포함되어 있지 않습니다.**
> 확인이 필요한 계정/권한 항목은 "어디서 확인하는지"를 함께 적어 두었습니다.

---

## 1. 소스코드 받기 & 수정 권한

이 프로젝트는 **GitHub**로 관리됩니다.

- **저장소:** `changmin0316-hub/veteran-club` (공개 여부는 저장소 소유자가
  GitHub > 저장소 > Settings 에서 확인)
- **운영에 배포되는 브랜치:** `main`
- **현재 운영 배포 커밋:** `git log` 최신 커밋 = `main` 최신. 정확한 배포 커밋은
  Vercel 대시보드 > Project > Deployments 의 "Production" 항목에서 커밋 해시로 확인합니다.

### 새 담당자에게 저장소 수정 권한 주기 (기존 소유자가 진행)
1. GitHub에서 `changmin0316-hub/veteran-club` 저장소로 이동
2. **Settings > Collaborators and teams** (개인 저장소면 **Collaborators**)
3. **Add people** → 새 담당자의 GitHub 사용자명 또는 이메일 입력
4. 권한은 **Write**(코드 push 가능) 또는 **Maintain** 부여
5. 새 담당자는 초대 메일/알림을 수락하면 됩니다.

### 소스 전체를 ZIP으로 전달하려면 (GitHub 없이 넘길 때)
비밀값·빌드 산출물·대용량 캐시를 뺀 소스만 압축합니다. 프로젝트 폴더에서:

```bash
cd /path/to/veteran-club
zip -r veteran-club-source.zip . -x "node_modules/*" ".next/*" ".git/*" ".env" ".env.*" "prisma/*.db" "prisma/*.db-journal"
```

> `.env`, `.env.production.local` 등 **실제 비밀값 파일은 반드시 제외**하세요.
> 받는 사람은 압축을 푼 뒤 `.env.example`을 복사해 `.env`를 새로 만들고 값을 채웁니다.
> 원본 위치(개발 PC): `~/Desktop/레이븐2길드/veteran-club`

---

## 2. 기술 스택 · 실행/빌드 방법

### 사용 기술
| 구분 | 내용 |
|------|------|
| 프레임워크 | **Next.js 15** (App Router) + **React 19** |
| 언어 | TypeScript 5 |
| 스타일 | Tailwind CSS v4 |
| DB ORM | **Prisma 6** |
| 운영 DB | **PostgreSQL (Neon, 서버리스)** |
| 로컬 DB | SQLite (옵션, 빠른 개발용) |
| 인증 | **iron-session**(쿠키 세션) + **bcryptjs**(비밀번호 해시) |
| 입력 검증 | zod |
| OCR | tesseract.js (출석 스크린샷에서 캐릭터명 자동 인식) |
| 배포 | **Vercel** (main 브랜치 자동 배포) + Vercel Cron |

### 필요한 프로그램 버전
- **Node.js 20 LTS 권장** (Next 15는 Node 18.18 이상 필요)
- npm (Node에 포함). yarn/pnpm도 가능하나 저장소에 `package-lock.json` 사용

### 설치 · 실행 · 빌드
```bash
# 1) 의존성 설치 (postinstall에서 prisma generate 자동 실행)
npm install

# 2) 환경변수 준비
cp .env.example .env
#   → .env 를 열어 값 채우기 (4번 항목 참고)

# 3) DB 스키마 반영 (Prisma)
npm run db:push

# 4) 초기 데이터 시드 (관리자 계정·군·출석 카테고리 등)
npm run db:seed

# 5) 개발 서버 실행 → http://localhost:3000
npm run dev

# 6) 운영 빌드 / 실행
npm run build
npm run start
```

### 그 외 명령어
| 명령 | 설명 |
|------|------|
| `npm run db:studio` | Prisma Studio(DB 뷰어) 실행 |
| `npm run db:seed` | 시드 데이터 생성 (`prisma/seed.ts`) |
| `npm run snapshot` | 월간 스탯 스냅샷 수동 실행 (`scripts/snapshot.mjs`) |
| `npm run lint` | ESLint 검사 |

### 폴더 구조 (요약)
```
veteran-club/
├─ prisma/
│  ├─ schema.prisma        # DB 스키마(모델 정의). 운영=postgresql / 로컬=sqlite 전환
│  └─ seed.ts              # 초기 데이터(관리자·군·출석카테고리) 시드
├─ scripts/
│  └─ snapshot.mjs         # 월간 스탯 스냅샷 스크립트
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx        # 최상위 레이아웃(폰트·다크테마)
│  │  ├─ globals.css       # 전역 스타일/디자인 토큰(색·숫자폰트 등)
│  │  ├─ login/
│  │  │  ├─ page.tsx       # ★ 로그인 화면
│  │  │  └─ Logo.tsx       #   로그인 로고
│  │  ├─ (main)/           # 로그인 후 화면들(공통 사이드바 레이아웃)
│  │  │  ├─ AppShell.tsx   # ★ 좌측 사이드바 네비 + 페이지 헤더
│  │  │  ├─ layout.tsx     #   로그인 가드 + AppShell 적용
│  │  │  ├─ users/         #   길드원 관리 (UsersClient.tsx)
│  │  │  ├─ hall/          #   명예의 전당 (HallClient.tsx)
│  │  │  ├─ attendance/    #   출석 현황
│  │  │  ├─ awards/        #   낙찰 통계
│  │  │  ├─ request/ event/ item/     # 분배 현황/등록, 아이템
│  │  │  ├─ closing/ adjustment/      # 시즌 결산, 분배금 정산
│  │  │  ├─ matching/ logs/ config/   # 매칭표, 활동 로그, 설정
│  │  │  └─ user/          #   내 정보(장비/천상 이미지 업로드)
│  │  └─ api/              # 서버 API 라우트
│  │     ├─ auth/login, auth/logout     # 로그인/로그아웃
│  │     ├─ members/ ...                # 길드원 CRUD, 비밀번호 초기화
│  │     ├─ attendance/ events/ bids/ … # 각 기능 API
│  │     └─ cron/snapshot               # 월간 스냅샷(크론)
│  └─ lib/
│     ├─ db.ts             # Prisma 클라이언트
│     ├─ session.ts        # iron-session 세션(쿠키 veteran_club_session)
│     ├─ auth.ts           # 비밀번호 해시/검증
│     ├─ guard.ts / page-guard.ts  # 로그인·권한 가드
│     ├─ stats.ts          # 스탯 스냅샷/증감 계산
│     ├─ settlement.ts     # 정산 계산
│     └─ ratelimit.ts, log.ts
├─ .env.example            # 환경변수 예시(값 없음)
├─ vercel.json             # Vercel Cron 설정
└─ package.json
```

### 주요 화면 수정 시 열어야 할 파일
| 화면/기능 | 파일 |
|-----------|------|
| **로그인 화면** | `src/app/login/page.tsx`, `src/app/login/Logo.tsx` |
| 로그인 처리(이름+비번) | `src/app/api/auth/login/route.ts` |
| 좌측 메뉴/사이드바·페이지 제목 | `src/app/(main)/AppShell.tsx` |
| 전역 색·폰트·디자인 토큰 | `src/app/globals.css` |
| 길드원 관리 표 | `src/app/(main)/users/UsersClient.tsx` |
| 명예의 전당 | `src/app/(main)/hall/HallClient.tsx` |
| DB 구조(테이블/컬럼) | `prisma/schema.prisma` |

---

## 3. 기존 주소 유지 — Vercel 권한 & 배포

> **아래 계정·요금제·소유자 정보는 코드로 확인할 수 없습니다.** 기존 소유자가
> Vercel 대시보드에서 직접 확인해야 하며, 확인 위치를 함께 적어 두었습니다.

### 3-1. 현재 프로젝트 확인 (기존 소유자)
- **대시보드:** https://vercel.com/dashboard 로그인
- `veteran-club-two.vercel.app` 도메인이 연결된 **프로젝트 이름**:
  Project > **Settings > Domains** 에서 해당 도메인이 보이는 프로젝트가 그것입니다.
  (`*.vercel.app` 기본 도메인은 프로젝트 이름에서 파생됩니다 — 보통 프로젝트명 `veteran-club-two`)
- **소유 계정/팀:** 대시보드 좌상단 **계정/팀 전환 메뉴**에서 이 프로젝트가 속한
  개인 계정 또는 팀(Team) 이름 확인
- **요금제:** 좌상단 계정/팀 선택 → **Settings > Billing** 에서 Hobby/Pro/Enterprise 확인

### 3-2. 새 담당자를 팀에 초대해 함께 배포 (Pro 이상 팀일 때)
1. (기존 소유자) Vercel > 해당 **Team > Settings > Members**
2. **Invite** → 새 담당자의 **Vercel 계정 이메일** 입력
3. 역할은 최소 **Member**(배포 가능). 설정/도메인까지 맡기면 **Owner/Admin**
4. 새 담당자는 초대 수락 후, 같은 팀의 프로젝트로 배포할 수 있습니다.
5. **GitHub 연동이 되어 있으면** 실제 배포는 "main에 push → 자동 배포"로 이뤄지므로,
   새 담당자에게는 1번(저장소 **Write** 권한)만 줘도 코드 수정→자동 배포가 됩니다.
   Vercel 팀 초대는 환경변수·도메인·배포 설정까지 직접 다뤄야 할 때 필요합니다.

### 3-3. Hobby 요금제라 팀 초대가 어려울 때
Hobby(개인) 계정은 팀 멤버 초대가 제한적입니다. 두 가지 방법:
- **(권장) GitHub로만 협업:** 새 담당자에게 저장소 Write 권한을 주고, 기존 소유자의
  Vercel이 그 저장소의 `main`을 자동 배포하도록 둡니다. 새 담당자는 코드만 수정/push하면
  기존 소유자 계정으로 자동 배포됩니다. (환경변수 변경이 필요할 때만 소유자가 대신 처리)
- **수정본 전달 배포:** 새 담당자가 수정본을 PR 또는 ZIP/패치로 전달 → 기존 소유자가
  검토 후 `main`에 반영하면 자동 배포됩니다.

### 3-4. 새 담당자가 완전히 인수(프로젝트 이전)할 때
1. (기존 소유자) Vercel > 프로젝트 > **Settings > General > Transfer Project**
2. 이전 대상(새 담당자의 개인 계정 또는 팀) 선택 후 진행
3. **`*.vercel.app` 기본 도메인(= veteran-club-two.vercel.app)도 함께 이전됩니다.**
   이전 완료 후 새 소유자 계정의 Project > Settings > Domains 에 그대로 보이는지 확인하세요.
   (만약 프로젝트 이름을 바꾸면 기본 도메인도 바뀌므로, 주소 유지를 원하면 이름을 바꾸지 마세요.)
4. GitHub 연결도 새 소유자 쪽에서 다시 연결(Authorize)해야 자동 배포가 이어집니다.
5. 환경변수는 이전 시 함께 넘어가지만, 비밀값은 새 소유자가 **재확인/재설정** 권장.

### 3-5. 배포 설정 · 운영 브랜치 · 배포 후 확인
- **운영 브랜치:** `main` (Production). main에 push → Vercel 자동 빌드·배포
- **빌드 명령:** `prisma generate && next build` (package.json의 `build`)
- **크론:** `vercel.json` → `/api/cron/snapshot` 매일 15:00 UTC(=한국 00:00) 실행
- **배포 후 확인 방법:**
  1. Vercel > Deployments 에서 최신 배포가 **Ready** 인지 확인
  2. 브라우저에서 https://veteran-club-two.vercel.app/login 접속 (새로고침 Cmd/Ctrl+Shift+R)
  3. 로그인 화면이 정상 표시되는지, 테스트 계정으로 **로그인 성공** 하는지 확인
  4. 로그인 후 주요 화면(길드원 관리/출석/명예의 전당)이 열리는지 확인

---

## 4. 환경변수 & 연결 서비스

환경변수 이름과 용도는 **[`.env.example`](./.env.example)** 에 정리되어 있습니다.
실제 값은 저장소에 없으며, 운영 값은 **Vercel > Settings > Environment Variables** 에 있습니다.

| 변수 | 용도 |
|------|------|
| `DATABASE_URL` | 운영 DB(Neon Postgres) 풀링 연결 문자열 |
| `DATABASE_URL_UNPOOLED` | Neon 직접(Unpooled) 연결 — Prisma `db push`/마이그레이션용 |
| `SESSION_PASSWORD` | 로그인 세션 쿠키 암호화 키(32자 이상) |
| `CRON_SECRET` | `/api/cron/snapshot` 크론 호출 인증 키 |
| `DISABLE_INPROCESS_CRON` | 서버리스에서 인프로세스 크론 끄기(`"true"`) |
| `SEED_ADMIN_NAME` / `SEED_ADMIN_PASSWORD` | 시드 시 최초 관리자 계정 |

### 연결된 외부 서비스
| 서비스 | 용도 | 접근 권한 주는 방법 |
|--------|------|---------------------|
| **Neon** (PostgreSQL) | 운영 데이터베이스 | Neon 대시보드(https://console.neon.tech) 로그인 → 해당 프로젝트 > **Settings > Members** 에서 새 담당자 이메일 초대. 연결 문자열은 Neon > 프로젝트 > **Connection Details**(Pooled / Direct 두 가지)에서 확인 |
| **Vercel** | 호스팅·배포·크론 | 3번 항목 참고 |
| **GitHub** | 소스 저장소 | 1번 항목 참고 |
| **tesseract.js** | 출석 이미지 OCR | 외부 계정 불필요(브라우저/런타임에서 동작, 언어데이터 자동 다운로드) |

> 파일 저장: 장비/천상 이미지는 **별도 스토리지 없이 DB에 data URL(문자열)로 저장**됩니다
> (WebP로 리사이즈·인코딩). 외부 파일 스토리지 계정은 사용하지 않습니다.

---

## 5. 테스트 계정 · 백업 · 알려진 이슈

### 권한(Role)
`ADMIN`(최고관리자) · `COMMANDER`(운영진) · `MEMBER`(일반회원) 3단계.

### 테스트 계정 준비
- **관리자 계정:** `npm run db:seed` 시 `SEED_ADMIN_NAME`/`SEED_ADMIN_PASSWORD`
  (미지정 시 개발용 기본값)로 생성됩니다. **최초 로그인 후 반드시 비밀번호를 변경**하세요.
- **일반회원 테스트 계정:** 관리자로 로그인 → **길드원 관리**에서 길드원 등록 →
  해당 길드원 **비번초기화** 실행 → 발급된 임시 비밀번호로 로그인.
  (임시 비밀번호 규칙은 `src/app/api/members/reset-password/route.ts` 상단 상수에 정의)
- 로그인은 **캐릭터명 + 비밀번호**로 하며, 캐릭터명은 대소문자를 구분하지 않습니다.

### 수정 전 백업
- **코드:** 수정 전 새 브랜치에서 작업하거나 커밋을 남기세요.
  ```bash
  git checkout -b backup/작업전-$(date +%Y%m%d)   # 백업 브랜치
  git add -A && git commit -m "백업: 작업 전 상태"
  ```
  또는 1번의 ZIP 명령으로 소스 스냅샷 보관.
- **데이터베이스(Neon):** Neon은 **Point-in-Time Restore(브랜치/복원)** 를 지원합니다.
  Neon 대시보드 > 프로젝트 > **Branches** 에서 복원 지점용 브랜치를 만들거나,
  `pg_dump "$DATABASE_URL" > backup_$(date +%Y%m%d).sql` 로 덤프를 받아 두세요.
  (스키마 변경 `npm run db:push` 전에는 반드시 백업)

### 배포/운영 주의사항
- `main`에 push하면 **즉시 운영 배포**됩니다. 큰 변경은 별도 브랜치 → PR 검토 후 머지 권장.
- DB 스키마 변경은 **자동 반영되지 않습니다.** 스키마 수정 후 `npm run db:push`를
  운영 DB(`DATABASE_URL`/`DATABASE_URL_UNPOOLED` 설정 상태)로 **수동 실행**해야 합니다.
- 로컬에서 SQLite로 개발할 때는 `prisma/schema.prisma`의 datasource를 sqlite로 바꿔
  테스트하고, **커밋 전 반드시 postgresql로 되돌리세요.**

### 알려진 이슈 / 미완성
- 쟁탈전 킬 수(명예의 전당 "쟁탈전 업적 임박" 카드) 데이터는 아직 입력 전이라 비어 있을 수
  있습니다. 관리자가 명예의 전당 매트릭스에서 직접 입력하면 반영됩니다.
- 출석 이미지 OCR은 스크린샷 화질/폰트에 따라 인식률이 달라질 수 있어, 인식 후
  참석자 체크를 사람이 확인하는 것을 권장합니다.
- 이미지 업로드는 WebP를 지원하지 않는 구형 브라우저에서 JPEG로 자동 폴백됩니다.

---

## 부록: 자주 쓰는 명령 요약
```bash
npm install            # 설치
npm run dev            # 개발 서버 (localhost:3000)
npm run build          # 운영 빌드
npm run db:push        # DB 스키마 반영
npm run db:seed        # 초기 데이터 시드
npm run db:studio      # DB 뷰어
```
