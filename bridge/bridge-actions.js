import { agency, callers } from "../agency.js";
import { draftAction, publicActions } from "../site-actions.js";
import { openDraft } from "../draft.js";

export function registerActions(actions) {
  for (const action of publicActions) {
    actions.register({ ...action, effect: "read", availability: "bridge", callerOrigins: callers });
  }
  actions.register({
    ...draftAction,
    effect: "write",
    availability: "bridge",
    callerOrigins: callers,
    confirmsInWindow: true,
    execute: (args, context) => {
      if (!document.querySelector("link[data-civic-style]")) {
        const style = document.createElement("link");
        style.rel = "stylesheet";
        style.href = new URL("../civic.css", import.meta.url).href;
        style.dataset.civicStyle = "";
        document.head.append(style);
      }
      document.body.classList.add(agency.id, "bridge-page");
      document.title = "Maple Ward " + agency.name;
      return openDraft(args, context);
    },
  });
}
