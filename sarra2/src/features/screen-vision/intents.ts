// src/features/screen-vision/intents.ts

export type VisionIntent = 
  | 'screen.watch.start' 
  | 'screen.look.now' 
  | 'screen.watch.stop' 
  | 'screen.status' 
  | 'none';

const INTENT_PATTERNS: Record<VisionIntent, RegExp[]> = {
  'screen.watch.start': [
    /sarra regarde mon ecran/i,
    /regarde mon ecran/i,
    /ouvre les yeux/i,
    /tu peux voir mon ecran/i
  ],
  'screen.look.now': [
    /tu vois ca/i,
    /qu'est-ce que tu vois/i,
    /qu est ce que tu vois/i,
    /regarde ca/i,
    /c'est quoi ca/i,
    /c est quoi ca/i,
    /lis ce qui est ecrit/i
  ],
  'screen.watch.stop': [
    /arrete de regarder/i,
    /ferme les yeux/i,
    /ne regarde plus/i,
    /stop le partage/i
  ],
  'screen.status': [
    /tu vois mon ecran/i
  ],
  'none': []
};

/**
 * Normalizes text by removing accents and punctuation.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove accents
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "") // Remove punctuation
    .trim();
}

/**
 * Matches a transcript to a vision intent.
 */
export function matchIntent(transcript: string): VisionIntent {
  const normalized = normalizeText(transcript);
  
  for (const [intent, patterns] of Object.entries(INTENT_PATTERNS)) {
    if (intent === 'none') continue;
    for (const pattern of patterns) {
      if (pattern.test(normalized)) {
        return intent as VisionIntent;
      }
    }
  }

  // Special case for conversational "tu vois"
  if (normalized.includes("tu vois")) {
    // Only trigger if it contains explicit markers
    const hasMarker = /ecran|ca|ceci/i.test(normalized);
    const isQuestion = normalized.includes("?") || /qu|comment|pourquoi|est-ce/i.test(normalized);
    
    if (hasMarker && isQuestion) {
      return 'screen.look.now';
    }
  }

  return 'none';
}