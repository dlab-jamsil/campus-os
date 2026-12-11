export function StudentScopeEmptyState() {
  return (
    <section className="section-panel" role="status">
      <strong>학생 정보를 연결하고 있습니다.</strong>
      <p>학생 API 연결이 완료되면 계정에 연결된 학생 ID 기준으로 수업과 자료를 표시합니다.</p>
    </section>
  );
}

export function StaffScopeEmptyState() {
  return (
    <section className="section-panel" role="status">
      <strong>직원 업무 정보를 연결하고 있습니다.</strong>
      <p>권한에 맞는 캠퍼스 업무 API가 연결되면 허용된 요약과 작업만 표시합니다.</p>
    </section>
  );
}

export function CapabilityEmptyState({ description, title }: { description: string; title: string }) {
  return (
    <section className="section-panel" role="status">
      <strong>{title}</strong>
      <p>{description}</p>
    </section>
  );
}
