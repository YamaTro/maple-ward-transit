import { agency } from "./agency.js";
import { friendlyDate } from "./dates.js";
import { checkDraft, stops } from "./services.js";

export const definition = {
  title: "Review your student pass draft",
  choice: "Boarding stop",
  choices: stops,
  key: "origin",
  label: value => value,
  check: checkDraft,
  detail: data => friendlyDate(data.date) + ", boarding at " + data.origin,
};

export { openDraft } from "./draft-form.js";
export { agency };
