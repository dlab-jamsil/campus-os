import { useState } from "react";
import type { ContestGuide } from "../../entities/contest/contest-guides";
import type { ContestRegistration } from "../../entities/contest/contest-registrations";
import type { KeyedResources } from "../../shared/lib/keyed-resources";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { ContestRegistrationEditor, type RegistrationActions } from "./ContestRegistrationEditor";

type Props = {
  initialId: string;
  contests: ContestGuide[];
  registrations: KeyedResources<ContestRegistration[]>;
  actions: RegistrationActions;
  onClose: () => void;
};

export function ContestQuickEntry({ initialId, contests, registrations, actions, onClose }: Props) {
  const [contestId, setContestId] = useState(initialId);
  const [existing, setExisting] = useState<ContestRegistration | null>(null);
  const items = registrations.data[contestId];
  const failed = registrations.failed.includes(contestId);
  const picker = <>
    <strong>대회</strong>
    <SearchableSelect ariaLabel="대회 선택" placeholder="대회를 선택하세요" listPlacement="inline"
      value={contestId} autoFocus={!contestId}
      disabled={actions.saveResult.isPending || actions.saveRegistration.isPending || actions.removeRegistration.isPending}
      options={contests.map(item => ({ value: item.id, label: item.name, description: item.organizer }))}
      onChange={id => {
        if (id === contestId) return;
        setExisting(null);
        setContestId(id);
      }} />
    {failed && <div role="alert">참가 명단을 불러오지 못했습니다. <button type="button" className="ghost-button" onClick={registrations.retry}>다시 불러오기</button></div>}
    {contestId && !failed && !items && <p role="status">참가 명단을 불러오는 중입니다.</p>}
  </>;
  return <ContestRegistrationEditor key={contestId + ":" + (existing?.id ?? "new")} contestId={contestId}
    initial={existing} actions={actions} onClose={onClose} contestPicker={picker} ready={!!items && !failed}
    openExisting={id => {
      const row = items?.find(item => item.studentId === id);
      if (row) setExisting(row);
      return !!row;
    }} />;
}
