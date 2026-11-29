// src/features/screen-vision/useScreenVision.ts

import { useState, useEffect, useRef, useCallback } from 'react';
import { CaptureService, CaptureStatus } from './captureService';
import { FrameSampler } from './frameSampler';
import { GeminiVisionProvider } from './visionProvider';
import { matchIntent } from './intents';

interface UseScreenVisionOptions {
  enabled: boolean;
  proxyEndpoint: string;
}

export function useScreenVision({ enabled, proxyEndpoint }: UseScreenVisionOptions) {
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const captureServiceRef = useRef<CaptureService | null>(null);
  const samplerRef = useRef<FrameSampler | null>(null);
  const providerRef = useRef<GeminiVisionProvider | null>(null);
  
  const watchTimerRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!enabled) return;

    providerRef.current = new GeminiVisionProvider(proxyEndpoint);
    samplerRef.current = new FrameSampler();
    captureServiceRef.current = new CaptureService({
      onStatusChange: (newStatus) => setStatus(newStatus),
      onTrackEnded: () => {
        samplerRef.current?.clearBuffer();
      }
    });

    // Keyboard shortcut Alt+Shift+S to stop
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 's') {
        captureServiceRef.current?.stopCapture();
        samplerRef.current?.clearBuffer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      captureServiceRef.current?.stopCapture();
      samplerRef.current?.clearBuffer();
    };
  }, [enabled, proxyEndpoint]);

  // Watch mode inactivity auto-stop (90s)
  useEffect(() => {
    if (status !== 'watching') return;

    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current > 90000) {
        captureServiceRef.current?.stopCapture();
        samplerRef.current?.clearBuffer();
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [status]);

  const authorizeAndStart = useCallback(async () => {
    if (!captureServiceRef.current) return;
    try {
      await captureServiceRef.current.startCapture();
      lastActivityRef.current = Date.now();
    } catch (e) {
      console.error("Authorization failed", e);
    }
  }, []);

  const stop = useCallback(() => {
    captureServiceRef.current?.stopCapture();
    samplerRef.current?.clearBuffer();
  }, []);

  const processTranscript = useCallback(async (transcript: string): Promise<string | null> => {
    if (!enabled) return null;
    lastActivityRef.current = Date.now();

    const intent = matchIntent(transcript);
    
    if (intent === 'screen.watch.start') {
      if (status === 'idle') {
        await authorizeAndStart();
        return "Je regarde.";
      }
      return "Je regarde déjà.";
    }

    if (intent === 'screen.watch.stop') {
      stop();
      return "Je ne vois plus rien.";
    }

    if (intent === 'screen.status') {
      return status === 'watching' ? "Oui, je vois ton écran." : "Non, mes yeux sont fermés.";
    }

    if (intent === 'screen.look.now' || status === 'watching') {
      const stream = captureServiceRef.current?.getStream();
      if (!stream) {
        return "Je ne vois rien. Tu dois d'abord m'autoriser à voir ton écran.";
      }

      const frame = await samplerRef.current?.captureFrame(stream, {
        maxDimension: 1280,
        quality: 0.7,
        format: 'image/jpeg',
        diffThreshold: 0.05
      });

      if (!frame || !providerRef.current) {
        return "Je ne distingue pas bien l'image, peux-tu zoomer ?";
      }

      try {
        const response = await providerRef.current.analyze([frame], transcript, 'fr');
        return response;
      } catch (e) {
        console.error("Vision analysis error", e);
        return "J'ai un petit souci pour analyser ton écran.";
      }
    }

    return null;
  }, [enabled, status, authorizeAndStart, stop]);

  return {
    status,
    authorizeAndStart,
    stop,
    processTranscript
  };
}