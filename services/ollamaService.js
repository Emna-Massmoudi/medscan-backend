const axios = require('axios');

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const OLLAMA_GENERATE_URL = `${OLLAMA_BASE_URL}/api/generate`;
const OLLAMA_TAGS_URL = `${OLLAMA_BASE_URL}/api/tags`;
const REQUEST_TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 120000);

const preferredModels = [
  process.env.OLLAMA_MODEL,
  'llama3.2:3b',
  'llama3.2',
  'llama3',
  'mistral',
].filter(Boolean);

let cachedModel = null;

async function listModels() {
  const response = await axios.get(OLLAMA_TAGS_URL, {
    timeout: 8000,
    proxy: false,
  });

  return (response.data.models || []).map((model) => model.name);
}

async function resolveModel() {
  if (cachedModel) return cachedModel;

  const installedModels = await listModels();
  console.log('[Ollama] Installed models:', installedModels.join(', ') || 'none');

  if (installedModels.length === 0) {
    throw new Error('Aucun modele Ollama installe. Lance: ollama pull llama3.2:3b');
  }

  cachedModel =
    preferredModels.find((model) => installedModels.includes(model)) ||
    installedModels[0];

  console.log(`[Ollama] Selected model: ${cachedModel}`);
  return cachedModel;
}

async function getOllamaStatus() {
  try {
    const models = await listModels();
    const selectedModel = await resolveModel();

    return {
      available: true,
      baseUrl: OLLAMA_BASE_URL,
      selectedModel,
      models,
    };
  } catch (error) {
    return {
      available: false,
      baseUrl: OLLAMA_BASE_URL,
      selectedModel: null,
      models: [],
      error: normalizeOllamaError(error),
    };
  }
}

async function askOllama(prompt, options = {}) {
  const model = await resolveModel();

  try {
    console.log(`[Ollama] POST ${OLLAMA_GENERATE_URL}`);
    console.log(`[Ollama] Model: ${model}`);

    const response = await axios.post(
      OLLAMA_GENERATE_URL,
      {
        model,
        prompt,
        stream: false,
        format: options.format,
        options: {
          temperature: options.temperature ?? 0.2,
          num_predict: options.numPredict ?? 300,
        },
      },
      {
        timeout: REQUEST_TIMEOUT_MS,
        proxy: false,
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );

    const text = response.data?.response;
    if (!text || !text.trim()) {
      throw new Error('Ollama a retourne une reponse vide');
    }

    console.log('[Ollama] Response received');
    return text.trim();
  } catch (error) {
    const message = normalizeOllamaError(error);
    console.error('[Ollama] Error:', message);
    throw new Error(message);
  }
}

function normalizeOllamaError(error) {
  if (error.code === 'ECONNREFUSED') {
    return `Ollama ne repond pas sur ${OLLAMA_BASE_URL}. Verifie que "ollama serve" est lance.`;
  }

  if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
    return 'La generation Ollama a depasse le delai autorise.';
  }

  if (error.response?.data?.error) {
    return error.response.data.error;
  }

  return error.message || 'Erreur Ollama inconnue';
}

function extractJson(text) {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  return match ? match[0] : cleaned;
}

module.exports = {
  askOllama,
  getOllamaStatus,
  extractJson,
};
