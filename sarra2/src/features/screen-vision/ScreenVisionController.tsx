// src/features/screen-vision/ScreenVisionController.tsx

import React, { useState } from 'react';
import { CaptureStatus } from './captureService';

interface Props {
  status: CaptureStatus;
  onAuthorize: () => void;
  onStop: () => void;
  enabled: boolean;
}

export const ScreenVisionController: React.FC<Props> = ({ status, onAuthorize, onStop, enabled }) => {
  if (!enabled) return null;

  const [showArmingModal, setShowArmingModal] = useState(false);

  return (
    <div className="screen-vision-controller">
      {status === 'idle' && (
        <button className="vision-btn" onClick={() => setShowArmingModal(true)}>
          Activer les yeux de Sarra
        </button>
      )}

      {status === 'watching' && (
        <div className="privacy-indicator">
          <span className="pulse-dot"></span>
          <span>Sarra voit ton écran</span>
          <button className="stop-btn" onClick={onStop}>Arrêter (Alt+Shift+S)</button>
        </div>
      )}

      {showArmingModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Partage d'écran requis</h3>
            <p>Sarra a besoin d'accéder à votre écran pour voir ce que vous faites. Privilégiez le partage d'onglet ou de fenêtre.</p>
            <div className="modal-actions">
              <button onClick={() => { setShowArmingModal(false); onAuthorize(); }}>
                Autoriser le partage
              </button>
              <button onClick={() => setShowArmingModal(false)}>Annuler</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};