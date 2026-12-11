import { getReportRecipients, getReportMessages, sendReportMessage, retryReportMessage } from "../../entities/portal-report/link-message-api";
import { getMessageTemplates } from "../../entities/messages/api/message-repository";
import { useMemo } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import type { PortalReportAccess } from "../../entities/portal-report/models";
import { actOnReport, getFeedbackSources, getReport, saveReport } from "../../entities/portal-report/api";
import { getPortfolio } from "../../entities/portfolio/api/portfolio-repository";

export function usePortalReportState(requester: AuthenticatedRequester | null): PortalReportAccess {
  return useMemo(() => {
    const authorized = () => { if (!requester) throw new Error("리포트에 접근할 권한이 없습니다."); return requester; };
    return {
      messages: { recipients: scope => getReportRecipients(authorized(), scope), history: scope => getReportMessages(authorized(), scope), send: (scope, input) => sendReportMessage(authorized(), scope, input), retry: (scope, id) => retryReportMessage(authorized(), scope, id), templates: () => getMessageTemplates(authorized()) },
      load: scope => getReport(authorized(), scope), sources: scope => getFeedbackSources(authorized(), scope),
      save: (scope, content, version) => saveReport(authorized(), scope, content, version),
      act: (scope, action, version) => actOnReport(authorized(), scope, action, version),
      works: async scope => {
        const r = authorized(), first = await getPortfolio(r, scope.studentId, 0);
        const items = [...first.items];
        for (let page = 1; page * first.size < first.total && first.size > 0; page++) items.push(...(await getPortfolio(r, scope.studentId, page)).items);
        return items.filter(work => work.status === "APPROVED");
      },
    };
  }, [requester]);
}
