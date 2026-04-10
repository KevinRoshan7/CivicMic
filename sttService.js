/**
 * Speech-To-Text Service
 * Provider: 'openai' (Whisper) | 'google' (Cloud Speech-to-Text)
 * Falls back gracefully if API keys are not configured.
 */

const fs   = require('fs');
const path = require('path');
const FormData = require('form-data');
const axios    = require('axios');

const LANG_MAP = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN', te: 'te-IN' };

// ── OpenAI Whisper ────────────────────────────────────────────────────────
const transcribeWithWhisper = async (audioPath, language = 'en') => {
  const form = new FormData();
  form.append('file', fs.createReadStream(audioPath));
  form.append('model', 'whisper-1');
  form.append('language', language);
  form.append('response_format', 'json');

  const res = await axios.post('https://api.openai.com/v1/audio/transcriptions', form, {
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      ...form.getHeaders(),
    },
  });

  return { text: res.data.text, provider: 'openai-whisper' };
};

// ── Google Cloud Speech ───────────────────────────────────────────────────
const transcribeWithGoogle = async (audioPath, language = 'en') => {
  const speech = require('@google-cloud/speech');
  const client = new speech.SpeechClient();
  const audio  = { content: fs.readFileSync(audioPath).toString('base64') };
  const config = {
    encoding:        'WEBM_OPUS',
    sampleRateHertz: 48000,
    languageCode:    LANG_MAP[language] || 'en-IN',
  };
  const [response] = await client.recognize({ audio, config });
  const text = response.results.map(r => r.alternatives[0].transcript).join(' ');
  return { text, provider: 'google-stt' };
};

// ── Translate to English (for routing/classification) ─────────────────────
const translateToEnglish = async (text, sourceLang) => {
  if (sourceLang === 'en' || !process.env.OPENAI_API_KEY) return text;
  try {
    const res = await axios.post('https://api.openai.com/v1/chat/completions', {
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a translation assistant. Translate the user\'s text to English. Return only the translation, nothing else.' },
        { role: 'user', content: text },
      ],
      max_tokens: 500,
    }, {
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    });
    return res.data.choices[0].message.content.trim();
  } catch {
    return text; // fallback
  }
};

// ── Auto-Classify Complaint ────────────────────────────────────────────────
const classifyComplaint = async (englishText) => {
  if (!process.env.OPENAI_API_KEY) {
    return { category: 'other', priority: 'medium', department: 'General', tags: [] };
  }
  try {
    const res = await axios.post('https://api.openai.com/v1/chat/completions', {
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You classify civic complaints. Return ONLY valid JSON with keys:
          category (one of: electricity,water,roads,sanitation,corruption,health,education,ration,other),
          priority (low|medium|high|critical),
          department (string, e.g. TANGEDCO, TWAD Board, PWD, Corporation),
          tags (array of max 3 short strings).`,
        },
        { role: 'user', content: englishText },
      ],
      max_tokens: 150,
    }, {
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    });
    return JSON.parse(res.data.choices[0].message.content.trim());
  } catch {
    return { category: 'other', priority: 'medium', department: 'General', tags: [] };
  }
};

// ── Main Entry ────────────────────────────────────────────────────────────
const transcribe = async (audioPath, language = 'en') => {
  const provider = process.env.STT_PROVIDER || 'openai';
  try {
    if (provider === 'google') return await transcribeWithGoogle(audioPath, language);
    return await transcribeWithWhisper(audioPath, language);
  } catch (err) {
    console.error('STT error:', err.message);
    return { text: '', error: err.message };
  }
};

module.exports = { transcribe, translateToEnglish, classifyComplaint };
