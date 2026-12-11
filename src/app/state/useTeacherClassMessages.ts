import type { TeacherHomeAccess } from "./useTeacherHomeState";
import type { ClassMessageCommands, ClassMessageInput } from "../../entities/messages/teacher-class-message-models";
import { getClassMessage, getClassMessageRecipients, recoverClassMessage, retryClassMessage, sendClassMessage } from "../../entities/messages/api/teacher-class-message-repository";
import { useAsyncCommand } from "./async-command";

export function useTeacherClassMessages(access: TeacherHomeAccess): ClassMessageCommands {
  const requester = () => {
    if (!access?.attendance) throw new Error("담당 수업의 문자 권한이 없습니다.");
    return access.requester;
  };
  const recipients = useAsyncCommand((sessionId: string) => getClassMessageRecipients(requester(), sessionId));
  const send = useAsyncCommand((input: ClassMessageInput) => sendClassMessage(requester(), input));
  const load = useAsyncCommand((input: Parameters<ClassMessageCommands["load"]>[0]) => getClassMessage(requester(), input));
  const recover = useAsyncCommand((input: Parameters<ClassMessageCommands["recover"]>[0]) => recoverClassMessage(requester(), input));
  const retry = useAsyncCommand((input: Parameters<ClassMessageCommands["retry"]>[0]) => retryClassMessage(requester(), input));
  return { loadRecipients: recipients.execute, send: send.execute, load: load.execute, recover: recover.execute, retry: retry.execute };
}
