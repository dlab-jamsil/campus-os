import type { ApiClient } from "../../../shared/api/api-client";

export type CurrentAccountRequester = Pick<ApiClient, "request">;

export type ChangePasswordInput = {
  currentPassword?: string;
  newPassword: string;
};

export const changeCurrentAccountPassword = async (
  requester: CurrentAccountRequester,
  input: ChangePasswordInput,
): Promise<void> => {
  await requester.request("/v1/accounts/me/password", {
    method: "PUT",
    body: input,
    cache: "no-store",
  });
};
