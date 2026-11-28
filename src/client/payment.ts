import { api } from "./api.ts";
import { CreatedPayment } from "./responses.ts";
import { goWithToast } from "./toast.ts";

/**
 * Record a payment, then go to `url` showing `message` with Undo, which
 * deletes it again (so it waits in Recently deleted like any delete).
 */
export async function recordPayment(
  groupId: number,
  payment: {
    fromMember: number | undefined;
    toMember: number | undefined;
    cents: number | null;
    date: string;
    note: string;
  },
  url: string,
  message: string,
): Promise<void> {
  const { id } = await api(
    "POST",
    `/api/groups/${groupId}/payments`,
    payment,
    CreatedPayment,
  );
  goWithToast(url, message, {
    url: `/api/payments/${id}`,
    method: "DELETE",
    done: "Payment deleted",
  });
}
