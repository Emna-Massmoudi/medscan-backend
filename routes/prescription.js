const express = require('express');
const router = express.Router();
const { askOllama, extractJson } = require('../services/ollamaService');

router.post('/', async (req, res) => {
  const ocrText = String(req.body?.ocrText || '').trim();

  if (!ocrText) {
    return res.status(400).json({
      success: false,
      error: 'ocrText requis',
      userMessage: 'Aucun texte OCR reçu.',
    });
  }

  try {
    const prompt = `
Tu es un assistant medical prudent. Analyse le texte OCR d'une ordonnance.
Objectif: extraire les medicaments, posologie, dosage, frequence, duree et donner des informations patient claires.
Ne pose jamais de diagnostic. Si une information manque, ecris "Non precise".

Texte scanne:
"${ocrText}"

Reponds uniquement en JSON valide, sans markdown:
{
  "medicaments": [
    {
      "nom": "nom du medicament",
      "dosage": "dose detectee, ex: 1000mg",
      "frequence": "frequence detectee, ex: 3 fois par jour",
      "duree": "duree du traitement si detectee",
      "instructions": "instructions de l'ordonnance",
      "role": "role du medicament en termes simples",
      "utilisationPrincipale": "utilisation principale habituelle",
      "categorieMedicale": "categorie medicale",
      "trancheAge": "tranche d'age habituelle ou Non precise",
      "contreIndications": ["contre-indication 1"],
      "effetsSecondaires": ["effet secondaire possible 1"],
      "precautions": ["precaution 1"],
      "interactions": ["interaction possible 1"],
      "conseilsUtilisation": ["conseil 1"],
      "frequenceHabituelle": "frequence habituelle generale",
      "niveauRisque": "Faible, Modere ou Eleve",
      "avertissementsImportants": ["avertissement 1"]
    }
  ],
  "resume": "resume global",
  "avertissements": [
    "Ne modifiez jamais un traitement sans avis medical.",
    "Demandez confirmation a un pharmacien si l'OCR semble incertain."
  ]
}
`.trim();

    const aiResponse = await askOllama(prompt, {
      format: 'json',
      temperature: 0.1,
      numPredict: 1200,
    });

    const parsedResult = JSON.parse(extractJson(aiResponse));
    return res.json({ success: true, data: parsedResult, fallback: false });
  } catch (error) {
    console.error('[Prescription] Error:', error.message);
    return res.status(503).json({
      success: false,
      error: error.message,
      userMessage:
        "Le service IA local n'est pas disponible pour expliquer l'ordonnance.",
      data: {
        medicaments: [],
        resume:
          "Impossible d'analyser l'ordonnance pour le moment. Vérifiez qu'Ollama est lancé.",
        avertissements: ['Ne modifiez jamais un traitement sans avis medical.'],
      },
      fallback: true,
    });
  }
});

module.exports = router;
