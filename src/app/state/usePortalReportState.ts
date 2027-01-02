import { getLearningEvidence } from "../../entities/feedback/api/learning-evidence";
import { getReportRecipients, getReportMessages, sendReportMessage, retryReportMessage } from "../../entities/portal-report/link-message-api";
import { getMessageTemplates } from "../../entities/messages/api/message-repository";
import { useMemo } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import type { PortalReportAccess } from "../../entities/portal-report/models";
import { actOnReport, createReportDraft, getFeedbackSources, getReport, refreshReportMetrics, saveReport, saveReportBlocks } from "../../entities/portal-report/api";
import { getReportEvents, reviewReport, submitReport } from "../../entities/portal-report/review-api";
import { getPortfolio } from "../../entities/portfolio/api/portfolio-repository";

export function usePortalReportState(requester: AuthenticatedRequester | null): PortalReportAccess {
  return useMemo(() => {
    const authorized = () => { if (!requester) throw new Error("리포트에 접근할 권한이 없습니다."); return requester; };
    return {
      messages: { recipients: scope => getReportRecipients(authorized(), scope), history: scope => getReportMessages(authorized(), scope), send: (scope, input) => sendReportMessage(authorized(), scope, input), retry: (scope, id) => retryReportMessage(authorized(), scope, id), templates: () => getMessageTemplates(authorized()) },
      learningEvidence: (enrollmentId, semesterId, signal) => getLearningEvidence(authorized(), enrollmentId, semesterId, signal),
      load: scope => getReport(authorized(), scope), sources: scope => getFeedbackSources(authorized(), scope),
      save: (scope, content, version) => saveReport(authorized(), scope, content, version),
      act: (scope, action, version) => actOnReport(authorized(), scope, action, version),
      draft: scope => createReportDraft(authorized(), scope),
      saveBlocks: (scope, blocks, version) => saveReportBlocks(authorized(), scope, blocks, version),
      refreshMetrics: (scope, period, version) => refreshReportMetrics(authorized(), scope, period, version),
      submit: (scope, version) => submitReport(authorized(), scope, version),
      review: (scope, version, decision) => reviewReport(authorized(), scope, version, decision),
      events: scope => getReportEvents(authorized(), scope),
      works: async scope => {
        const r = authorized(), first = await getPortfolio(r, scope.studentId, 0);
        const items = [...first.items];
        for (let page = 1; page * first.size < first.total && first.size > 0; page++) items.push(...(await getPortfolio(r, scope.studentId, page)).items);
        return items.filter(work => work.status === "APPROVED");
      },
    };
  }, [requester]);
}
