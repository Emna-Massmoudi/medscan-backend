const express = require('express');
const router = express.Router();
const { askOllama, extractJson } = require('../services/ollamaService');

router.post('/', async (req, res) => {
  const fatigueScore = Number(req.body?.fatigueScore);
  const eyeOpenProbability =
    req.body?.eyeOpenProbability == null
      ? null
      : Number(req.body.eyeOpenProbability);
  const mlLabel = String(req.body?.mlLabel || '').trim();

  if (!Number.isFinite(fatigueScore)) {
    return res.status(400).json({
      success: false,
      error: 'fatigueScore invalide',
      data: buildEyeFallback(0.5, eyeOpenProbability),
    });
  }

  const fallback = buildEyeFallback(fatigueScore, eyeOpenProbability);

  try {
    const prompt = `
Tu es un assistant medical.

Analyse strictement ces donnees de pre-diagnostic oculaire:
- fatigueScore: ${fatigueScore}
- eyeOpenProbability: ${eyeOpenProbability}
- mlLabel: ${mlLabel || 'non fourni'}

Regles:
- fatigueScore < 0.3 et eyeOpenProbability > 0.7 => Normal
- fatigueScore < 0.6 => Fatigue
- fatigueScore >= 0.6 => Irritation
- Ne donne pas de diagnostic definitif.

Reponds uniquement avec ce JSON:
{
  "etat": "Normal | Fatigue | Irritation",
  "explication": "phrase courte",
  "recommandations": ["conseil 1", "conseil 2"]
}
`.trim();

    const aiResponse = await askOllama(prompt, {
      format: 'json',
      temperature: 0.1,
      numPredict: 220,
    });

    const parsed = JSON.parse(extractJson(aiResponse));

    return res.json({
      success: true,
      data: {
        etat: parsed.etat || fallback.etat,
        explication: parsed.explication || fallback.explication,
        recommandations: Array.isArray(parsed.recommandations)
          ? parsed.recommandations
          : fallback.recommandations,
      },
      fallback: false,
    });
  } catch (error) {
    console.error('[Eyes] Ollama fallback:', error.message);

    return res.json({
      success: true,
      data: fallback,
      fallback: true,
      warning: error.message,
    });
  }
});

function buildEyeFallback(fatigueScore, eyeOpenProbability) {
  const isNormal = fatigueScore < 0.3 && (eyeOpenProbability ?? 1) > 0.7;
  const isFatigue = !isNormal && fatigueScore < 0.6;

  if (isNormal) {
    return {
      etat: 'Normal',
      explication: 'Vos yeux semblent en bon etat selon les donnees analysees.',
      recommandations: [
        'Continuez a prendre soin de vos yeux',
        'Faites des pauses regulieres devant les ecrans',
      ],
    };
  }

  if (isFatigue) {
    return {
      etat: 'Fatigue',
      explication: 'Des signes de fatigue oculaire legere sont detectes.',
      recommandations: [
        'Reposez vos yeux quelques minutes',
        'Reduisez la luminosite des ecrans',
      ],
    };
  }

  return {
    etat: 'Irritation',
    explication: 'Les donnees indiquent une fatigue ou irritation possible.',
    recommandations: [
      'Evitez de frotter vos yeux',
      'Consultez un professionnel si les symptomes persistent',
    ],
  };
}

module.exports = router;
