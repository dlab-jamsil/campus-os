# 포트폴리오 (#493)

## 구현 전 시안 기록

v14의 `s-home`, `s-works`, `a-profile`, `a-proxy`, `t-home`을 Orca 브라우저로 확인했다.
과정별 작품 묶음, 미리보기·제목·문자 상태, 목록 옆 읽기/편집 패널, 학생 소유와 대리 업로더 표시를 유지한다.
현재 과정의 도구를 먼저 보여주고 다른 도구는 펼친다. 먹색 버튼·흰 표면·6/8px 모서리를 사용한다.
작은 화면에서는 같은 순서로 한 열을 사용한다. 업로드 중 제출을 막고 승인 후 수정의 재검토 영향을 먼저 알린다.

## 확정된 연결 기준

- FE 기반: main f21b9d3 (PR485 병합).
- 작품: BE PR388 / acb39009a5d34ea6f0474b9d49c29debc0d4b701의 `docs/PORTFOLIO_API.md`.
- 파일: BE #384 / f1fa709의 `docs/RUNNER_MEDIA_API.md`.
- 실제 API prefix는 `/api/v1/portfolio`, 공통 client의 `/api` base를 제외한 `/v1/portfolio`를 전달한다.
- 학생 본인, 관리자, STUDENT_RECORDS가 있는 담당 강사만 접근한다. STAFF는 제외하며 서버가 최종 범위를 검증한다.
- 학사 courseId를 사용한다. 보드 content ID를 변환하거나 추정하지 않는다.
- 목록/검토 대기열은 `{items,total,page,size}`. 빈 목록은 성공한 빈 배열이다.
- 생성 POST works(Content), 수정 PUT works/id({version,content}), 제출/내리기 POST submit/withdraw({version}), 대표 PUT featured({version,featured}).
- 검토 POST review({version,decision,reviewNote,publicComment}). 수정 요청은 사유 필수. 공개는 APPROVE 또는 명시적인 create-and-publish({content,publicComment})만 사용한다.
- 400/422 입력 오류, 401 인증 만료, 403/404 범위 거부, 409 버전/상태 충돌, 500 서버 실패를 성공으로 처리하지 않는다. 충돌 시 재조회하며 편집 내용은 유지한다.
- 시간은 ISO instant이며 표시는 Asia/Seoul. source/media URL, mediaUploadId, 검토자/검토 문구, 제출/검토/공개 시간은 nullable이다.
- 파일은 세션 발급 → PUT bytes → complete → 작품 바인딩. signed mediaUrl은 저장하지 않고 mediaUploadId를 유지한다. 파일 처리 중 제출 금지.
- 보호자 공개/실행·영상 전용 화면은 #494/#495, 강사 홈·학생 프로필 조립은 #491/#490 후속 소유다.

## 조립 계약 (#490 / #491)

`useLmsData`의 선택적 `PortfolioAccess`를 인증된 requester, 세션별 scopeKey, 선택한 studentId와 canReview로 구성한다. 학생은 본인 ID만, 교직원은 STUDENT_RECORDS와 담당 범위를 확인한 후 전달한다. 큐는 studentId=null이다. 화면 전환/학생 전환 시 editor에 학생 ID를 key로 주어 이전 입력을 분리한다. 서버의 403/404는 목록이나 성공 안내로 대체하지 않는다.

```tsx
// 강사 홈 조립 (portfolio는 useLmsData의 반환값)
<PortfolioReviewPanel query={portfolio.query}
  onReview={portfolio.commands.review.execute}
  isPending={portfolio.commands.review.isPending} onPage={portfolio.setPage} />

// 학생 프로필: 읽기 패널과 대리 등록 열기는 조립 화면이 소유한다.
<StudentProfilePortfolio title="학생 작품" query={portfolio.query}
  onOpen={setSelectedWork} onCreate={() => setProxyOpen(true)} />
{proxyOpen && <PortfolioEditor key={student.id} studentId={student.id}
  studentName={student.name} courses={academicCourses} currentCourseId={currentCourseId}
  commands={portfolio.commands} canPublish={canReview}
  onClose={() => setProxyOpen(false)} onSaved={() => setProxyOpen(false)} />}
```

`PortfolioQuery`, `PortfolioCommands`, `PortfolioCourse`가 공개 props 타입이다. `canPublish`는 대리 등록에서만 전달하며 공개 체크는 기본 해제다. 기존 작품 편집은 승인 후에도 반드시 재검토하므로 공개 체크를 사용하지 않는다. 과정은 실제 학사 ID/name을 전달하고 명시적인 defaultTool이 있으면 우선 사용한다. 이름으로 확정할 수 없는 과정은 기타를 기본으로 한다.

#495는 `PortfolioWork.mediaType/mediaUploadId/mediaUrl/mediaAltText/sourceUrl`을 받아 실행·영상 표시를 조립할 수 있다. 이 PR은 링크의 외부 열기, 이미지 미리보기, 파일 업로드와 데이터 연결까지 제공한다. 서명 URL은 목록을 45초마다 다시 조회해 교체하고 오류/조회 중에는 미리보기를 숨긴다. 업로드 후 연결하지 않은 파일은 서버 TTL 정리 대상이며 클라이언트가 삭제 성공을 가정하지 않는다.

## 관리자 검토 대기열 (#34)

관리자 운영 홈은 `오늘 공유된 내용` 아래에 `PortfolioReviewPanel`을 조립한다. `usePortfolioState`에 `studentId=null`, `canReview=true`를 주어 `GET /v1/portfolio/review-queue?page&size`를 읽으며, 서버가 관리자에게 캠퍼스 전체 제출 작품을 제출 오래된 순으로 준다. 서버 대기열은 `page`, `size`만 받으므로 강사·반 필터는 두지 않는다. 행은 학생·상태·제목·과정·제출 시각(Asia/Seoul)을 보이고, 대기 건수는 0건이면 숨긴다. 운영 직원(STAFF)은 대기열을 요청하지 않는다.

## 검증 경계

브라우저/API 테스트는 명시적인 테스트 응답과 파일을 사용한다. 실제 DB 권한, 운영 계정, R2 CORS/서명 URL과 영상 재생은 이 검증으로 보장하지 않는다. BE PR388과 #384가 배포되어야 실제 저장과 파일 연결이 가능하다. 교직원 조립은 coordinator 합의에 따라 #490/#491 후속이며 이 PR에서 해당 소유 파일은 수정하지 않는다.
