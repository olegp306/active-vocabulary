import { decode } from 'jpeg-js';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Horizontal segment likely to be an underline stroke (or rule). Coordinates in **downscaled** image pixels.
 */
export type DetectedLine = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  angle: number;
};

export type DetectLinesResult = {
  lines: DetectedLine[];
  /** Width/height of the bitmap used (after internal resize). */
  bitmapWidth: number;
  bitmapHeight: number;
  /** 'js' = pure JS scan; 'unavailable' = decode failed. */
  mode: 'js' | 'unavailable';
};

const MAX_EDGE = 520;
const MIN_LINE_LENGTH_RATIO = 0.06;
const MAX_LINE_THICKNESS = 6;
const DARK_THRESHOLD = 165;

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function grayscale(data: Uint8Array, width: number, height: number): Uint8Array {
  const g = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    g[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  return g;
}

function binarize(gray: Uint8Array, width: number, height: number): Uint8Array {
  const b = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    b[i] = gray[i]! < DARK_THRESHOLD ? 1 : 0;
  }
  return b;
}

/**
 * Detects thin near-horizontal dark segments (underline candidates) using a downscaled JPEG.
 * Replace with OpenCV/native later for higher quality; API stays stable.
 */
export async function detectUnderlineCandidateLines(imageUri: string): Promise<DetectLinesResult> {
  let smallUri: string;
  try {
    const manipulated = await ImageManipulator.manipulateAsync(
      imageUri,
      [{ resize: { width: MAX_EDGE } }],
      { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG },
    );
    smallUri = manipulated.uri;
  } catch {
    return { lines: [], bitmapWidth: 0, bitmapHeight: 0, mode: 'unavailable' };
  }

  let b64: string;
  try {
    b64 = await FileSystem.readAsStringAsync(smallUri, { encoding: FileSystem.EncodingType.Base64 });
  } catch {
    void FileSystem.deleteAsync(smallUri, { idempotent: true }).catch(() => undefined);
    return { lines: [], bitmapWidth: 0, bitmapHeight: 0, mode: 'unavailable' };
  }

  void FileSystem.deleteAsync(smallUri, { idempotent: true }).catch(() => undefined);

  let width: number;
  let height: number;
  let rgba: Uint8Array;
  try {
    const decoded = decode(base64ToUint8Array(b64), { useTArray: true });
    width = decoded.width;
    height = decoded.height;
    rgba = decoded.data;
  } catch {
    return { lines: [], bitmapWidth: 0, bitmapHeight: 0, mode: 'unavailable' };
  }

  const gray = grayscale(rgba, width, height);
  const bw = binarize(gray, width, height);
  const minLen = Math.max(24, Math.floor(width * MIN_LINE_LENGTH_RATIO));

  type Run = { y: number; x1: number; x2: number };
  const runs: Run[] = [];

  for (let y = 0; y < height; y++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const on = x < width && bw[y * width + x] === 1;
      if (on && start < 0) start = x;
      if ((!on || x === width) && start >= 0) {
        const x2 = x === width ? width - 1 : x - 1;
        const len = x2 - start + 1;
        if (len >= minLen) runs.push({ y, x1: start, x2 });
        start = -1;
      }
    }
  }

  const merged: DetectedLine[] = [];
  let i = 0;
  while (i < runs.length) {
    const cluster: Run[] = [runs[i]!];
    let j = i + 1;
    while (j < runs.length) {
      const last = cluster[cluster.length - 1]!;
      const next = runs[j]!;
      if (next.y - last.y > MAX_LINE_THICKNESS) break;
      const overlap =
        Math.min(last.x2, next.x2) - Math.max(last.x1, next.x1) >= minLen * 0.35 ||
        Math.abs(next.x1 - last.x1) < minLen * 0.5;
      if (next.y === last.y + 1 && overlap) {
        cluster.push(next);
        j++;
      } else if (next.y <= last.y + MAX_LINE_THICKNESS && overlap) {
        cluster.push(next);
        j++;
      } else break;
    }

    const ys = cluster.map((r) => r.y);
    const yMid = (Math.min(...ys) + Math.max(...ys)) / 2;
    const x1 = Math.min(...cluster.map((r) => r.x1));
    const x2 = Math.max(...cluster.map((r) => r.x2));
    const length = x2 - x1;
    if (length >= minLen) {
      merged.push({
        x1,
        y1: yMid,
        x2,
        y2: yMid,
        length,
        angle: 0,
      });
    }
    i = j;
  }

  return {
    lines: merged,
    bitmapWidth: width,
    bitmapHeight: height,
    mode: 'js',
  };
}

/** Map line coordinates from the downscaled bitmap back to full-resolution image space. */
export function scaleLinesToImageSpace(
  lines: DetectedLine[],
  bitmapW: number,
  bitmapH: number,
  imageW: number,
  imageH: number,
): DetectedLine[] {
  if (bitmapW <= 0 || bitmapH <= 0 || lines.length === 0) return lines;
  const sx = imageW / bitmapW;
  const sy = imageH / bitmapH;
  return lines.map((l) => {
    const x1 = l.x1 * sx;
    const x2 = l.x2 * sx;
    const y1 = l.y1 * sy;
    const y2 = l.y2 * sy;
    return {
      x1,
      y1,
      x2,
      y2,
      length: Math.abs(x2 - x1),
      angle: l.angle,
    };
  });
}
