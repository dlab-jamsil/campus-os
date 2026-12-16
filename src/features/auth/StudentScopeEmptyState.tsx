export function StudentScopeEmptyState() {
  return (
    <section className="section-panel" role="status">
      <strong>학생 정보를 연결하고 있습니다.</strong>
      <p>수업이나 자료가 보이지 않으면 담당 선생님에게 계정 확인을 요청해 주세요.</p>
    </section>
  );
}

export function StaffScopeEmptyState() {
  return (
    <section className="section-panel" role="status">
      <strong>표시할 업무 정보가 없습니다.</strong>
      <p>필요한 메뉴가 보이지 않으면 관리자에게 권한 확인을 요청해 주세요.</p>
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
