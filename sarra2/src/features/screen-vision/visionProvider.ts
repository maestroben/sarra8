// src/features/screen-vision/visionProvider.ts

export interface Frame {
  dataUrl: string; // Base64 encoded image
  timestamp: number;
  width: number;
  height: number;
}

export interface VisionProvider {
  analyze(frames: Frame[], question: string, lang: "fr"): Promise<string>;
}

/**
 * Implementation using Gemini API via a secure server-side proxy.
 * This avoids exposing API keys in the client bundle.
 */
export class GeminiVisionProvider implements VisionProvider {
  private readonly apiUrl: string;
  
  constructor(proxyEndpoint: string) {
    this.apiUrl = proxyEndpoint;
  }

  async analyze(frames: Frame[], question: string, lang: "fr"): Promise<string> {
    if (frames.length === 0) {
      throw new Error("No frames provided for analysis");
    }
    
    // Use the most recent frame for single-image analysis
    const latestFrame = frames[frames.length - 1];
    
    const payload = {
      image: latestFrame.dataUrl.split(',')[1], // Remove data:image/...;base64, prefix
      mimeType: latestFrame.dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg',
      prompt: question,
      lang: lang
    };

    const response = await fetch(this.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Vision analysis failed: ${response.status} ${errorText}`);
    }

    const result = await response.json();
    return result.text || "";
  }
}