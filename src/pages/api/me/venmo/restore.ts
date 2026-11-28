import { route } from "../../../../api/http.ts";
import { undoRemoveVenmo } from "../../../../services/users.ts";

/** Undo removing the Venmo username (the toast's Undo); no new Venmo check. */
export const POST = route(({ ctx }) => undoRemoveVenmo(ctx));
