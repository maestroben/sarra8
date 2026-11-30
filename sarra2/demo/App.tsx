import React from 'react';
import ReactDOM from 'react-dom/client';
import './style.css';
import './screen-vision.css';

import { useScreenVision } from './features/screen-vision/useScreenVision';
import { ScreenVisionController } from './features/screen-vision/ScreenVisionController';

// Mock the environment variable for now, will be replaced by Vite's import.meta.env
const VITE_ENABLE_SCREEN_VISION = import.meta.env.VITE_ENABLE_SCREEN_VISION === 'true';
const PROXY_ENDPOINT = '/api/vision'; // Relative to the server, will be proxied by Electron or Vite dev server

function App() {
  const { status, authorizeAndStart, stop, processTranscript } = useScreenVision({
    enabled: VITE_ENABLE_SCREEN_VISION,
    proxyEndpoint: PROXY_ENDPOINT,
  });

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).processVisionTranscript = processTranscript;
    }
  }, [processTranscript]);

  // TODO: Integrate with existing STT and TTS systems
  // For now, we'll just log the transcript and the vision response
  const handleTranscript = async (transcript) => {
    console.log('Transcript received:', transcript);
    if (VITE_ENABLE_SCREEN_VISION) {
      const visionResponse = await processTranscript(transcript);
      if (visionResponse) {
        console.log('Vision response:', visionResponse);
        // Speak the visionResponse using TTS
        // We need to access the audio panel's `cfg` and `voices` and `picker`
        // Since we can't easily access them, we'll use a global or a callback
        if ((window as any).speakVisionResponse) {
          (window as any).speakVisionResponse(visionResponse);
        }
      }
    }
  };

  // TODO: Add a way to trigger handleTranscript from the STT system
  // For testing purposes, we can simulate a transcript:
  React.useEffect(() => {
    if (VITE_ENABLE_SCREEN_VISION && status === 'watching') {
      // Simulate a transcript after a short delay once watching starts
      const timer = setTimeout(() => {
        handleTranscript('Qu'est-ce que tu vois sur cet écran ?');
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [status]);

  return (
    <div>
      {/* Render the existing application content here */}
      {/* For now, we'll just render the controller */}
      <ScreenVisionController 
        status={status}
        onAuthorize={authorizeAndStart}
        onStop={stop}
        enabled={VITE_ENABLE_SCREEN_VISION}
      />
      {/* TODO: Add a way to display vision responses */}
    </div>
  );
}

// Find the root element and render the App
const rootElement = document.getElementById('root');
if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} else {
  console.error('Root element #root not found in index.html');
}
