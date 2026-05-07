const express = require('express');
const router = express.Router();
const { askOllama } = require('../services/ollamaService');

router.post('/', async (req, res) => {
  const message = String(req.body?.message || '').trim();

  if (!message) {
    return res.status(400).json({
      success: false,
      error: 'message requis',
      userMessage: 'Veuillez écrire une question.',
    });
  }

  try {
    console.log('[Chat] Message received:', message);

    const prompt = `
Tu es un assistant medical dans une application de pre-diagnostic.

Regles:
- Reponds en francais.
- Sois simple, clair et rassurant.
- Ne donne pas de diagnostic definitif.
- Conseille de consulter un professionnel en cas de symptomes graves.
- Reponds en 3 a 6 phrases maximum.

Question utilisateur:
${message}
`.trim();

    const aiResponse = await askOllama(prompt, {
      temperature: 0.25,
      numPredict: 350,
    });

    return res.json({
      success: true,
      response: aiResponse,
      fallback: false,
    });
  } catch (error) {
    console.error('[Chat] Error:', error.message);

    return res.status(503).json({
      success: false,
      error: error.message,
      userMessage:
        "Le service IA local n'est pas disponible. Vérifiez qu'Ollama est lancé et qu'un modèle est installé.",
      response:
        "Je n'arrive pas à joindre l'IA locale pour le moment. Vérifiez qu'Ollama est lancé, puis réessayez.",
      fallback: true,
    });
  }
});

module.exports = router;
