// src/features/screen-vision/frameSampler.ts

import { Frame } from './visionProvider';

export interface SamplerOptions {
  maxDimension: number;
  quality: number;
  format: 'image/jpeg' | 'image/webp';
  diffThreshold: number; // 0 to 1
}

export class FrameSampler {
  private videoElement: HTMLVideoElement;
  private canvas: HTMLCanvasElement;
  private diffCanvas: HTMLCanvasElement;
  private lastDiffData: Uint8ClampedArray | null = null;
  private ringBuffer: Frame[] = [];
  private readonly MAX_BUFFER_SIZE = 3;
  private readonly TTL_MS = 60000;

  constructor() {
    this.videoElement = document.createElement('video');
    this.videoElement.autoplay = true;
    this.videoElement.muted = true;
    this.canvas = document.createElement('canvas');
    this.diffCanvas = document.createElement('canvas');
    this.diffCanvas.width = 32;
    this.diffCanvas.height = 32;
  }

  public async captureFrame(stream: MediaStream, options: SamplerOptions): Promise<Frame | null> {
    if (this.videoElement.srcObject !== stream) {
      this.videoElement.srcObject = stream;
      await new Promise((resolve) => {
        this.videoElement.onloadedmetadata = resolve;
      });
    }

    if (this.videoElement.videoWidth === 0 || this.videoElement.videoHeight === 0) {
      return null;
    }

    const { width, height } = this.calculateDimensions(
      this.videoElement.videoWidth,
      this.videoElement.videoHeight,
      options.maxDimension
    );

    this.canvas.width = width;
    this.canvas.height = height;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(this.videoElement, 0, 0, width, height);
    
    const dataUrl = this.canvas.toDataURL(options.format, options.quality);
    const frame: Frame = {
      dataUrl,
      timestamp: Date.now(),
      width,
      height
    };

    this.addToBuffer(frame);
    return frame;
  }

  public hasChangedSignificantly(stream: MediaStream, threshold: number): boolean {
    const ctx = this.diffCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return true;

    ctx.drawImage(this.videoElement, 0, 0, 32, 32);
    const currentData = ctx.getImageData(0, 0, 32, 32).data;

    if (!this.lastDiffData) {
      this.lastDiffData = currentData;
      return true;
    }

    let diff = 0;
    for (let i = 0; i < currentData.length; i += 4) {
      // Simple grayscale diff
      const r1 = currentData[i], g1 = currentData[i+1], b1 = currentData[i+2];
      const r2 = this.lastDiffData[i], g2 = this.lastDiffData[i+1], b2 = this.lastDiffData[i+2];
      
      const v1 = (r1 + g1 + b1) / 3;
      const v2 = (r2 + g2 + b2) / 3;
      
      diff += Math.abs(v1 - v2);
    }

    const avgDiff = diff / (32 * 32 * 255);
    this.lastDiffData = currentData;

    return avgDiff > threshold;
  }

  public clearBuffer(): void {
    this.ringBuffer = [];
    this.lastDiffData = null;
  }

  private calculateDimensions(srcW: number, srcH: number, maxDim: number): { width: number; height: number } {
    let width = srcW;
    let height = srcH;

    if (width > height) {
      if (width > maxDim) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      }
    } else {
      if (height > maxDim) {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    return { width, height };
  }

  private addToBuffer(frame: Frame): void {
    const now = Date.now();
    // Remove expired frames
    this.ringBuffer = this.ringBuffer.filter(f => now - f.timestamp < this.TTL_MS);
    
    this.ringBuffer.push(frame);
    
    if (this.ringBuffer.length > this.MAX_BUFFER_SIZE) {
      this.ringBuffer.shift();
    }
  }

  public getBuffer(): Frame[] {
    const now = Date.now();
    return this.ringBuffer.filter(f => now - f.timestamp < this.TTL_MS);
  }
}