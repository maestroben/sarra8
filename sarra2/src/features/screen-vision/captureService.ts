// src/features/screen-vision/captureService.ts

export type CaptureStatus = 'idle' | 'arming' | 'watching' | 'error';

export interface CaptureOptions {
  video: {
    frameRate: { ideal: number; max: number };
  };
  audio: boolean;
  preferCurrentTab: boolean;
  selfBrowserSurface: string;
  surfaceSwitching: string;
  systemAudio: string;
}

export class CaptureService {
  private stream: MediaStream | null = null;
  private status: CaptureStatus = 'idle';
  private onStatusChange: (status: CaptureStatus) => void;
  private onTrackEnded: () => void;

  constructor(callbacks: { 
    onStatusChange: (status: CaptureStatus) => void;
    onTrackEnded: () => void;
  }) {
    this.onStatusChange = callbacks.onStatusChange;
    this.onTrackEnded = callbacks.onTrackEnded;
  }

  public getStatus(): CaptureStatus {
    return this.status;
  }

  public async startCapture(): Promise<MediaStream> {
    if (this.stream && this.stream.active) {
      return this.stream;
    }

    const constraints: any = {
      video: { frameRate: { ideal: 5, max: 10 } },
      audio: false,
      preferCurrentTab: false,
      selfBrowserSurface: "exclude",
      surfaceSwitching: "include",
      systemAudio: "exclude"
    };

    try {
      this.stream = await navigator.mediaDevices.getDisplayMedia(constraints);
      
      const videoTrack = this.stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          this.stopCapture();
          this.onTrackEnded();
        };
      }

      this.setStatus('watching');
      return this.stream;
    } catch (error) {
      this.setStatus('error');
      console.error("Failed to start screen capture:", error);
      throw error;
    }
  }

  public stopCapture(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    this.setStatus('idle');
  }

  public getStream(): MediaStream | null {
    return this.stream && this.stream.active ? this.stream : null;
  }

  private setStatus(status: CaptureStatus): void {
    this.status = status;
    this.onStatusChange(status);
  }
}