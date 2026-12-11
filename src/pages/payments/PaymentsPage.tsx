import styles from "./PaymentsPage.module.css";

export function PaymentsPage() {
  return <div className={styles.page}>
    <section className={styles.notice}>
      <h2>결제 연동 준비 중</h2>
      <p>현재 결제 내역과 정산은 기존 외부 문서에서 관리합니다. 결제 데이터 기준이 확정되기 전까지 이 화면에는 완료·미납 상태를 표시하지 않습니다.</p>
    </section>
  </div>;
}
