// EVREN, the AI platform of Türkiye's Presidency of Defence Industries. It
// speaks the OpenAI format and answers from Türkiye.
const { WhisperGateway } = require("./vercel");
const { validModel } = require("./providers");

const base = "https://evren-llmapi.ssyz.org.tr/v1";
async function evrenModels(key, request = fetch) {
  if (!key) return [];
  const response = await request(base + "/models", {
    headers: { Authorization: "Bearer " + key },
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Evren model list unavailable.");
  const { data } = await response.json();
  if (!Array.isArray(data)) throw Error("Evren model list unavailable.");
  return data
    .filter(
      (m) =>
        validModel("evren", m?.id) &&
        ["chat", "vision_chat"].includes(m.task) &&
        m.capabilities?.vision === true &&
        m.capabilities.tools === true,
    )
    .map(({ id }) => ({ id }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

class Evren extends WhisperGateway {
  static stream = true;
  static label = "Evren";
  static endpoint = base + "/chat/completions";
  // On by default. Both models were slower with it and finished fewer tasks.
  options() {
    return { ...super.options?.(), thinking: false };
  }
}

module.exports = { Evren, evrenModels };
