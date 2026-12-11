import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { asArray, asId, asIsoInstant, asNullableId, asNullableString, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";

export type ClassStudentNoteRequester = {
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

export type ClassStudentNote = {
  id: string;
  enrollmentId: string;
  classSessionId: string | null;
  authorAccountId: string;
  authorName: string | null;
  body: string;
  recordedAt: string;
  version: number;
};

const parseNote = (value: unknown, path: string): ClassStudentNote => {
  const note = asRecord(value, path);
  const classSessionId = asNullableId(note.classSessionId, `${path}.classSessionId`);
  return {
    id: String(asId(note.id, `${path}.id`)),
    enrollmentId: String(asId(note.enrollmentId, `${path}.enrollmentId`)),
    classSessionId: classSessionId === null ? null : String(classSessionId),
    authorAccountId: String(asId(note.authorAccountId, `${path}.authorAccountId`)),
    authorName: asNullableString(note.authorName, `${path}.authorName`),
    body: asString(note.body, `${path}.body`),
    recordedAt: asIsoInstant(note.recordedAt, `${path}.recordedAt`),
    version: asNonNegativeInteger(note.version, `${path}.version`),
  };
};

export const getClassStudentNotes = async (requester: ClassStudentNoteRequester, enrollmentId: string, signal?: AbortSignal) => {
  const response = await requester.request(`/v1/class-student-notes?enrollmentId=${encodeURIComponent(enrollmentId)}`, { signal });
  return asArray(response.data, "response").map((note, index) => parseNote(note, `response[${index}]`));
};

/** Single-note reads preserve access to session-linked notes after enrollment ends. */
export const getClassStudentNote = async (requester: ClassStudentNoteRequester, noteId: string, signal?: AbortSignal) => {
  const id = asId(Number(noteId), "noteId");
  const response = await requester.request(`/v1/class-student-notes/${id}`, { signal });
  return parseNote(response.data, "response");
};

export const createClassStudentNote = async (requester: ClassStudentNoteRequester, input: { enrollmentId: string; classSessionId?: string; body: string }) => {
  const response = await requester.request("/v1/class-student-notes", { method: "POST", body: {
    enrollmentId: Number(input.enrollmentId),
    classSessionId: input.classSessionId ? Number(input.classSessionId) : null,
    body: input.body,
  } });
  return parseNote(response.data, "response");
};

export const updateClassStudentNote = async (requester: ClassStudentNoteRequester, input: { id: string; version: number; body: string }) => {
  const response = await requester.request(`/v1/class-student-notes/${encodeURIComponent(input.id)}`, { method: "PUT", body: { version: input.version, body: input.body } });
  return parseNote(response.data, "response");
};
