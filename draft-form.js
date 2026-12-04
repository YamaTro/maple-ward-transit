import { agency, definition } from "./draft.js";
import { localDate, offsetDate } from "./dates.js";

export function openDraft(initial = {}, context) {
  if (context?.callerOrigin) {
    const checked = definition.check(initial);
    if (!checked.ok) return checked;
  }
  const dialog = document.createElement("dialog");
  dialog.className = "civic-dialog";
  dialog.setAttribute("aria-labelledby", "draft-title");
  const form = document.createElement("form");
  const heading = document.createElement("h2");
  heading.id = "draft-title";
  heading.textContent = definition.title;
  heading.tabIndex = -1;
  heading.autofocus = true;

  const intro = document.createElement("p");
  intro.textContent = "Save these details in this browser for your visit. The agency will check your documents in person.";
  const dateLabel = document.createElement("label");
  dateLabel.textContent = "Visit date";
  const date = document.createElement("input");
  date.type = "date";
  date.required = true;
  date.value = initial.date || offsetDate(localDate(), 1);
  dateLabel.append(date);

  const choiceLabel = document.createElement("label");
  choiceLabel.textContent = definition.choice;
  const choice = document.createElement("select");
  for (const value of definition.choices) {
    choice.append(new Option(definition.label(value), value));
  }
  choice.value = initial[definition.key] || definition.choices[0];
  choiceLabel.append(choice);

  const getDraft = () => definition.check({ date: date.value, [definition.key]: choice.value });
  const docs = document.createElement("p");
  docs.textContent = "Bring " + getDraft().documents.join(" and ") + ".";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  const save = document.createElement("button");
  save.className = "button";
  save.textContent = "Confirm & save draft";
  const cancel = document.createElement("button");
  cancel.className = "button secondary";
  cancel.type = "button";
  cancel.textContent = "Cancel";
  buttons.append(save, cancel);
  form.append(heading, intro, dateLabel, choiceLabel, docs, status, buttons);
  dialog.append(form);
  document.body.append(dialog);

  return new Promise(resolve => {
    let result = { ok: false, reason: "Draft cancelled." };
    form.addEventListener("submit", event => {
      event.preventDefault();
      const checked = getDraft();
      if (!checked.ok) {
        status.textContent = checked.reason;
        return;
      }
      const reference = "MW-" + crypto.randomUUID().slice(0, 8).toUpperCase();
      try {
        localStorage.setItem("maple-draft:" + agency.id, JSON.stringify({ ...checked, reference }));
      } catch {
        status.textContent = "This browser could not save the draft. Check your storage settings.";
        return;
      }
      result = { ok: true, reference, summary: definition.detail(checked) };
      dialog.close();
    });
    cancel.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
    }, { once: true });
    dialog.showModal();
  });
}

export function savedDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem("maple-draft:" + agency.id));
    if (draft?.reference && definition.check(draft).ok) {
      return "Saved draft " + draft.reference + " for " + definition.detail(draft) + ".";
    }
  } catch {
    // Browser storage is optional for reading public guidance.
  }
  return "";
}
