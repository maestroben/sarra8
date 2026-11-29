"use strict";
/* Envoi réel des requêtes TTS vers les API des fournisseurs.
   Chaque constructeur renvoie { url, options } pour fetch(). */

const SONIC_VERSION = "2025-05-22";

function builders() {
  return {
    elevenlabs: (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath.replace("{voice_id}", o.voice || p.api.voiceDefault),
      options: {
        method: "POST",
        headers: {
          "xi-api-key": o.key,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: o.text,
          model_id: o.model && o.model.startsWith("eleven") ? o.model : "eleven_multilingual_v2",
        }),
      },
    }),

    cartesia: (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath,
      options: {
        method: "POST",
        headers: {
          Authorization: `Bearer ${o.key}`,
          "Cartesia-Sonic-Version": SONIC_VERSION,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          model_id: o.model || "sonic-3",
          transcript_text: o.text,
          voice: { mode: "id", id: o.voice || p.api.voiceDefault },
          output_format: { container: "mp3", encoding: "mp3", sample_rate: 44100 },
        }),
      },
    }),

    rime: (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath,
      options: {
        method: "POST",
        headers: {
          Authorization: `Bearer ${o.key}`,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          speaker: o.voice || p.api.voiceDefault,
          text: o.text,
          modelId: o.model || "mist",
        }),
      },
    }),

    "fish-audio": (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath,
      options: {
        method: "POST",
        headers: {
          Authorization: `Bearer ${o.key}`,
          Referer: "https://fish.audio",
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: o.text,
          format: "mp3",
          mp3_bitrate: 128,
          normalize: true,
          latency: "normal",
          ...(o.voice ? { reference_id: o.voice } : {}),
        }),
      },
    }),

    deepgram: (p, o) => ({
      url: `${p.api.baseUrl}/v1/speak?model=${encodeURIComponent(o.voice || p.api.voiceDefault)}&encoding=mp3`,
      options: {
        method: "POST",
        headers: {
          Authorization: `Token ${o.key}`,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({ text: o.text }),
      },
    }),

    "google-cloud-tts": (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath,
      options: {
        method: "POST",
        headers: {
          "X-goog-api-key": o.key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          input: { text: o.text },
          voice: {
            languageCode: (o.voice || p.api.voiceDefault).split("-").slice(0, 2).join("-"),
            name: o.voice || p.api.voiceDefault,
          },
          audioConfig: { audioEncoding: "MP3" },
        }),
      },
    }),

    "azure-speech": (p, o) => {
      const voice = o.voice || p.api.voiceDefault;
      const ssml =
        `<speak version='1.0' xml:lang='fr-FR'><voice name='${voice}'>` +
        String(o.text).replace(/[<>&]/g, "") + `</voice></speak>`;
      return {
        url: p.api.baseUrl + p.api.ttsPath,
        options: {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": o.key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-16khz-128kbitrate-mono-mp3",
            "User-Agent": "FreeVoiceAPI/1.0",
          },
          body: ssml,
        },
      };
    },

    murf: (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath,
      options: {
        method: "POST",
        headers: {
          "api-key": o.key,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          voiceId: o.voice || p.api.voiceDefault,
          text: o.text,
          format: "MP3",
          rate: 0,
          pitch: 0,
        }),
      },
    }),

    hume: (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath,
      options: {
        method: "POST",
        headers: {
          "X-Hume-Api-Key": o.key,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({ utterances: [{ text: o.text }] }),
      },
    }),

    sarvam: (p, o) => ({
      url: p.api.baseUrl + p.api.ttsPath,
      options: {
        method: "POST",
        headers: {
          "api-subscription-key": o.key,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          text: o.text,
          target_language_code: (o.voice && o.voice.includes("-")) ? o.voice : "hi-IN",
          speaker: o.voice && !o.voice.includes("-") ? o.voice : p.api.voiceDefault,
        }),
      },
    }),
  };
}

/** Extrait un buffer audio d'une réponse (octets bruts, base64 JSON, ou URL). */
async function extractAudio(res) {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (ct.startsWith("audio/") || ct.includes("octet-stream") || ct.includes("mpeg")) {
    return Buffer.from(await res.arrayBuffer());
  }
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = null; }
  if (json) {
    if (json.audioContent) return Buffer.from(json.audioContent, "base64");         // Google
    if (Array.isArray(json.audios) && json.audios[0]) return Buffer.from(json.audios[0], "base64"); // Sarvam
    const url = json.audioFile || json.audio_url || json.url || json.audioStreamUrl; // Murf & co
    if (url && typeof url === "string" && url.startsWith("http")) {
      const dl = await fetch(url);
      if (!dl.ok) throw new Error(`Téléchargement audio HTTP ${dl.status}`);
      return Buffer.from(await dl.arrayBuffer());
    }
  }
  throw new Error("Réponse sans audio exploitable : " + text.slice(0, 200));
}

/**
 * Envoie une requête TTS au fournisseur.
 * @returns {{ok: boolean, status: number, buffer?: Buffer, contentType?: string, error?: string}}
 */
async function forwardTts(provider, { key, text, voice, model }) {
  const build = builders()[provider.id];
  if (!build) return { ok: false, status: 0, error: "Constructeur indisponible pour " + provider.id };
  if (!provider.api.routable) return { ok: false, status: 0, error: provider.api.notRoutableReason || "Non routable" };

  const { url, options } = build(provider, { key, text, voice, model });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 300);
      return { ok: false, status: res.status, error: `HTTP ${res.status} — ${body}` };
    }
    const buffer = await extractAudio(res);
    return {
      ok: true,
      status: res.status,
      buffer,
      contentType: res.headers.get("content-type") || "audio/mpeg",
    };
  } catch (e) {
    return { ok: false, status: 0, error: e.name === "AbortError" ? "Délai dépassi (45 s)" : e.message };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { forwardTts };
