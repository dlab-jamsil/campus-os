import { createStudent, getStudentDetail, replaceStudentGuardians, updateStudentProfile, type GuardianRelationInput, type StudentOnboardingInput, type StudentProfileInput, type StudentRequester } from "./student-directory-repository";

export type StudentGridChange =
  | { kind: "create"; input: StudentOnboardingInput }
  | { kind: "load"; id: string }
  | { kind: "profile"; profile: StudentProfileInput }
  | { kind: "guardians"; id: string; guardians: GuardianRelationInput[] };

// Refresh once at the end of the batch. Single registration would navigate away after each creation.
export async function runStudentGridChange(requester: StudentRequester, change: StudentGridChange) {
  switch (change.kind) {
    case "load": return getStudentDetail(requester, change.id);
    case "create": return createStudent(requester, change.input);
    case "profile": return updateStudentProfile(requester, change.profile);
    case "guardians": return replaceStudentGuardians(requester, change.id, change.guardians);
  }
}

export type SendStudentChange = (change: StudentGridChange) => ReturnType<typeof runStudentGridChange>;
