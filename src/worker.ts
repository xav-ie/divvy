import { handle } from "@astrojs/cloudflare/handler";
import { DurableObject } from "cloudflare:workers";
import { useDb } from "./db/connection.ts";
import { migrate } from "./db/migrate.ts";
import { pushesSettled } from "./services/notifications.ts";
import { remindTurns } from "./services/chores.ts";
import { remindDue } from "./services/recurring.ts";

/**
 * The whole app runs inside one Durable Object, so every request shares its
 * SQLite database and `transactionSync` keeps multi-step writes atomic. A
 * household's traffic fits one instance many times over.
 */
export class Divvy extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    useDb(ctx.storage);
    migrate(ctx.storage);
  }

  override fetch(request: Request): Promise<Response> {
    return handle(request, this.env, this.ctx as unknown as ExecutionContext);
  }

  /**
   * Daily: remind payers of repeating bills that came due (bills never post
   * on their own; a person adds or skips each month), and push chore turns
   * starting today.
   */
  async recur(): Promise<void> {
    for (const r of remindDue(this.ctx.storage))
      console.log(
        `"${r.title}" (repeating ${r.recurringId}) is due for ${r.month}`,
      );
    const reminded = remindTurns(this.ctx.storage);
    if (reminded) console.log(`Reminded ${reminded} chore turns`);
    await pushesSettled();
  }
}

const divvy = (env: Env) => env.DIVVY.getByName("divvy");

export default {
  fetch: (request, env) => divvy(env).fetch(request),
  async scheduled(_controller, env) {
    await divvy(env).recur();
  },
} satisfies ExportedHandler<Env>;
