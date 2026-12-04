import { agency, partners } from "./agency.js";
import { localDate, offsetDate } from "./dates.js";
import { makePlan, money } from "./plan.js";
import { ActionRegistry, Engine, TraceBus } from "./runtime/index.js";
import { setActionWindowPrompt } from "./runtime/action-transport.js";

const select = id => document.getElementById(id);
const status = select("assistant-status");
const runButton = select("run");
const settings = select("settings");
const settingsDialog = select("settings-dialog");
const model = select("model");
const provider = select("provider");
const keyInput = select("api-key");
const result = select("plan");
const trace = new TraceBus();
const publicReads = [];
const peerWarnings = new Set();
const siteBase = new URL("./", import.meta.url);
const providers = {
  otari: { router: "https://api.otari.ai/api/v1", model: "alibaba/qwen3.8-flash", label: "Otari" },
  openrouter: { router: "https://openrouter.ai/api/v1", model: "openai/gpt-4.1-mini", label: "OpenRouter" },
};
let engine;
let setup;
let running = false;
let draftRunning = false;
let traceCount = 0;

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function agencyAt(base) {
  const normalized = new URL(base + (base.endsWith("/") ? "" : "/")).href;
  if (normalized === siteBase.href) return agency.id;
  return Object.keys(partners).find(id => partners[id].base === normalized);
}

function labelFor(id) {
  return id === agency.id ? agency.name : partners[id]?.label || "Partner agency";
}

function recordTrace(title, input, output, url) {
  const entry = element("li");
  const details = element("details");
  details.append(element("summary", title));
  if (url) {
    const link = element("a", url);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    details.append(link);
  }
  details.append(element("h4", "Input"), element("pre", JSON.stringify(input, null, 2)));
  if (output !== undefined) details.append(element("h4", "Output"), element("pre", JSON.stringify(output, null, 2)));
  entry.append(details);
  select("trace-events").append(entry);
  select("trace-count").textContent = ++traceCount + (traceCount === 1 ? " entry" : " entries");
}

// Observe actual site action calls, including remote registry entries installed by
// the official bridge. The runtime still validates, dispatches actions and returns receipts.
class CivicActionRegistry extends ActionRegistry {
  register(scope, definition, execute = definition.execute) {
    const owner = agencyAt(scope.base);
    const observed = async (input, context) => {
      const output = await execute(input, context);
      if (definition.effect === "read" && running && owner) {
        publicReads.push({ agency: owner, name: definition.name, input, output });
        recordTrace(labelFor(owner) + " · website_" + definition.name, input, output);
      }
      return output;
    };
    return super.register(scope, definition, observed);
  }
}

trace.addEventListener("event", ({ detail: event }) => {
  if (!running) return;
  if (event.kind === "remote_fetch" && event.phase === "end") {
    const label = Object.values(partners).find(peer => peer.networkUrl === event.url)?.label || "Partner agency";
    recordTrace("Network discovery · " + label, { network: event.url }, event.fetchedUrls || event.error,
      event.fetchedUrls?.hocon);
  }
  if (event.kind === "remote_call" && event.phase === "end") {
    recordTrace("Partner agent · " + event.brand, event.requestPayload?.user_message, event.responsePreview || event.error,
      event.fetchedUrls?.hocon);
  }
  if (event.kind === "tool" && event.toolKind === "remote network" && event.phase === "end"
      && /The user declined|Skipped |Error from/.test(event.resultPreview || "")) {
    peerWarnings.add("One agency did not return a usable answer. Check its entry in the Agent Web Trace.");
    recordTrace("Partner request · " + event.tool, event.args, event.resultPreview);
  }
});

function askConsent(info) {
  const dialog = select("consent-dialog");
  const message = String(info.requestText || "");
  if (message.length > 140 || /@|\b(?:\+?\d[\d ()-]{7,}\d)\b|\b(?:sk-or-|otk_)/i.test(message.replaceAll(/\b\d{4}-\d{2}-\d{2}\b/g, ""))) {
    recordTrace("Partner request blocked", { agency: info.peerLabel }, "The request was too long or contained possible private details.");
    return Promise.resolve("decline");
  }
  const peer = Object.values(partners).find(candidate => new URL(candidate.base).host === info.peerOrigin);
  if (!peer) return Promise.resolve("decline");
  select("consent-destination").textContent = "Allow " + peer.label + " (" + new URL(peer.base).origin + ") to answer this request?";
  select("consent-request").textContent = message;
  dialog.returnValue = "decline";
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "allow" ? "allow" : "decline"), { once: true });
    dialog.showModal();
  });
}

function makeEngine(configuration) {
  const instance = new Engine({
    originUrl: siteBase.href,
    sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    trace,
    byokKey: configuration?.key,
    modelOverride: configuration?.model,
    routerOverride: configuration?.router,
  });
  instance.actions = new CivicActionRegistry();
  instance.onConsent = askConsent;
  return instance;
}

settings.addEventListener("click", () => {
  if (setup) provider.value = setup.provider;
  model.value = setup?.model || providers[provider.value].model;
  select("settings-status").textContent = setup ? "A key is active for " + providers[provider.value].label + "." : "";
  settingsDialog.showModal();
});
select("settings-close").addEventListener("click", () => settingsDialog.close());
settingsDialog.addEventListener("close", () => { keyInput.value = ""; });
provider.addEventListener("change", () => {
  model.value = providers[provider.value].model;
  select("settings-status").textContent = "";
});
select("settings-form").addEventListener("submit", async event => {
  event.preventDefault();
  const save = event.submitter;
  const choice = providers[provider.value];
  const key = keyInput.value.trim();
  const configuredModel = model.value.trim();
  if (key === "demo" || !key || !configuredModel) return;
  if ((provider.value === "otari" && key.startsWith("sk-or-")) || (provider.value === "openrouter" && key.startsWith("otk_"))) {
    select("settings-status").textContent = "Choose the provider that issued this key.";
    return;
  }
  const router = key.startsWith("otk_v1_eu_") && provider.value === "otari"
    ? "https://eu.api.otari.ai/api/v1" : choice.router;
  const next = { key, model: configuredModel, router, provider: provider.value };
  save.disabled = true;
  try {
    const candidate = makeEngine(next);
    await candidate.loadTop();
    setup = next;
    engine = candidate;
    select("key-state").textContent = choice.label + " key ready";
    select("forget-key").hidden = false;
    status.textContent = "Your next planning request will check that the provider accepts your key and model.";
    settingsDialog.close();
  } catch {
    provider.value = setup?.provider || provider.value;
    select("settings-status").textContent = "The local agent could not start. Check that the site files are available.";
  } finally {
    save.disabled = false;
  }
});
select("forget-key").addEventListener("click", () => {
  setup = undefined;
  engine = undefined;
  trace.events.length = 0;
  trace.spans.clear();
  select("key-state").textContent = "AI key needed";
  select("forget-key").hidden = true;
  status.textContent = "Add an Otari or OpenRouter key to build a plan.";
  result.replaceChildren(element("h3", "Your action plan"), element("p", "Build a new plan after adding a key."));
  publicReads.length = 0;
  select("trace-events").replaceChildren();
  traceCount = 0;
  select("trace-count").textContent = "No calls yet";
  settingsDialog.close();
});

const request = select("request");
for (const [index, preset] of agency.presets.entries()) {
  const button = element("button", preset, "preset");
  button.type = "button";
  button.addEventListener("click", () => {
    request.value = agency.samples[index];
    request.focus();
  });
  select("presets").append(button);
}

const writeDefinitions = {
  library: "library_card_draft",
  transit: "student_pass_draft",
};
let draftModule;
if (writeDefinitions[agency.id]) {
  import("./draft.js").then(module => {
    draftModule = module;
    return import("./draft-form.js");
  }).then(module => {
    select("draft-status").textContent = module.savedDraft();
    select("manual-draft").hidden = false;
    select("manual-draft").addEventListener("click", async () => {
      const receipt = await draftModule.openDraft();
      select("draft-status").textContent = receipt.ok ? "Draft saved. Reference " + receipt.reference + "." : receipt.reason;
    });
  }).catch(error => { console.error("Draft setup failed", error); });
}

function renderDraft(container, action, context = "") {
  if (!action) return;
  const peer = partners[action.agency];
  const ref = peer && peer.networkUrl + "#" + action.name;
  if (peer && !engine.actions.entries.has(ref)) return;
  const block = element("div", undefined, "draft-action");
  const button = element("button", "Review & Confirm", "button secondary");
  button.type = "button";
  button.setAttribute("aria-label", "Review & Confirm " + labelFor(action.agency) + " draft");
  const note = element("p", context || labelFor(action.agency) + " draft");
  const receipt = element("p");
  receipt.setAttribute("role", "status");
  block.append(note, button, receipt);
  container.append(block);
  button.addEventListener("click", async () => {
    if (draftRunning || running) return;
    draftRunning = true;
    button.disabled = true;
    settings.disabled = true;
    runButton.disabled = true;
    receipt.textContent = "";
    try {
      let returned;
      if (peer) {
        const proposal = engine.actions.prepare({ kind: "action", action: ref, arguments: action.args });
        // The visitor has just selected a labeled draft button. Open the first-party
        // bridge directly from this gesture; its owning agency still confirms the save.
        setActionWindowPrompt(({ url }) => {
          const popup = window.open(url, "_blank", "popup,width=700,height=640");
          if (!popup) throw new Error("Allow popups to open the agency form.");
          return Promise.resolve(popup);
        });
        const [record] = await engine.actions.execute(proposal, async () => true, crypto.randomUUID());
        returned = record.status === "succeeded" ? record.result : { ok: false, reason: record.error };
        recordTrace("Agency draft · " + peer.label, action.args, returned);
      } else {
        returned = await draftModule.openDraft(action.args);
      }
      receipt.textContent = returned.ok ? "Draft saved. Reference " + returned.reference + "." : returned.reason;
    } catch {
      receipt.textContent = "The agency form could not open. Check whether your browser blocked the popup.";
    } finally {
      setActionWindowPrompt(null);
      draftRunning = false;
      button.disabled = false;
      settings.disabled = false;
      runButton.disabled = false;
    }
  });
}

function renderPlan(plan, fallback) {
  result.replaceChildren(element("h3", plan.steps.length ? plan.title : "Plan needs more information"));
  if (!plan.steps.length) {
    result.append(element("p", fallback || "No agency facts were verified for this request. Try a scenario or use the service information below."));
    return;
  }
  const list = element("ol", undefined, "timeline");
  for (const step of plan.steps) {
    const item = element("li");
    const heading = element("h4");
    const checked = element("input");
    checked.type = "checkbox";
    checked.setAttribute("aria-label", "Mark " + step.title + " complete");
    heading.append(checked, document.createTextNode(step.title));
    item.append(element("p", step.when, "step-time"), heading, element("p", step.text));
    if (step.documents.length) item.append(element("p", "Bring " + step.documents.join(" and ") + ".", "documents"));
    renderDraft(item, step.action);
    list.append(item);
  }
  result.append(list);
  renderDraft(result, plan.pass, "Student commuter pass draft");
  for (const note of [...plan.notices, ...peerWarnings]) result.append(element("p", note, "plan-note"));
  if (plan.fees.length) {
    const fees = element("dl", undefined, "fee-list");
    for (const [title, amount] of plan.fees) fees.append(element("dt", title), element("dd", amount === 0 ? "Free" : money(amount)));
    result.append(element("h4", "Fee summary"), fees);
  }
  const print = element("button", "Print checklist", "text-button");
  print.type = "button";
  print.addEventListener("click", () => window.print());
  result.append(print);
}

select("prompt-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (running || draftRunning) return;
  if (!setup) {
    settings.click();
    return;
  }
  const input = request.value.trim();
  if (!input) return;
  running = true;
  settings.disabled = true;
  runButton.disabled = true;
  publicReads.length = 0;
  peerWarnings.clear();
  trace.events.length = 0;
  trace.spans.clear();
  traceCount = 0;
  select("trace-count").textContent = "No calls yet";
  select("trace-events").replaceChildren();
  result.replaceChildren(element("h3", "Checking agency information"), element("p", "Review any requests to contact partner agencies."));
  status.textContent = "Checking civic services…";
  engine.resetHistory();
  const today = localDate();
  try {
    const answer = await engine.runTurn(input + "\n\nPlanning dates in Asia/Tokyo: today " + today + ", tomorrow " + offsetDate(today, 1) + ".");
    const plan = makePlan(publicReads, agency.id);
    renderPlan(plan, answer.text);
    status.textContent = plan.steps.length ? "Plan ready. Open the trace to see the source lookups." : "No verified service steps were returned.";
  } catch {
    renderPlan(makePlan(publicReads, agency.id));
    status.textContent = "The provider request did not finish. Check your key, model ID and connection in AI settings.";
  } finally {
    running = false;
    settings.disabled = false;
    runButton.disabled = false;
    engine.resetHistory();
  }
});

try {
  // Check publication and action registration without performing inference.
  await makeEngine().loadTop();
  status.textContent = "Add an Otari or OpenRouter key to build a plan. You can browse the services below without a key.";
  settings.disabled = false;
  runButton.disabled = false;
} catch (error) {
  status.textContent = "The planner could not start. Service information is available below.";
  console.error("Planner startup failed", error);
}
