import { useMemo } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { getMessageTemplates } from "../../entities/messages/api/message-repository";
import { getReportMessages, getReportRecipients, retryReportMessage, sendReportMessage } from "../../entities/portal-report/link-message-api";
import { getReportNoticeRows, sendReportNoticeBatch } from "../../entities/portal-report/notice-api";
import type { ReportNoticeAccess } from "../../entities/portal-report/notice-models";

/** 공개한 리포트의 보호자 안내(학생별·반별). 서버가 담당 반·FEEDBACK_WRITE·관리자 권한을 다시 확인한다. */
export function useReportNoticeState(requester: AuthenticatedRequester | null): ReportNoticeAccess {
  return useMemo(() => {
    const authorized = () => { if (!requester) throw new Error("리포트에 접근할 권한이 없습니다."); return requester; };
    return {
      overview: (semesterId, phase, options) => getReportNoticeRows(authorized(), semesterId, phase, options),
      sendBatch: input => sendReportNoticeBatch(authorized(), input),
      messages: phase => ({
        recipients: scope => getReportRecipients(authorized(), { ...scope, phase }),
        history: scope => getReportMessages(authorized(), { ...scope, phase }),
        send: (scope, input) => sendReportMessage(authorized(), { ...scope, phase }, input),
        retry: (scope, id) => retryReportMessage(authorized(), { ...scope, phase }, id),
        templates: () => getMessageTemplates(authorized()),
      }),
    };
  }, [requester]);
}
