import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';

import {
  OCR_JPEG_QUALITY,
  prepareImageForOcr,
} from '@/src/services/images/prepareImageForOcr';

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (err) => reject(err instanceof Error ? err : new Error('Invalid image')),
    );
  });
}

function approxBytesFromBase64(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

function mimeForDataUrl(uri: string): string {
  const u = uri.toLowerCase();
  if (u.includes('.png')) return 'image/png';
  if (u.includes('.webp')) return 'image/webp';
  if (u.includes('.gif')) return 'image/gif';
  return 'image/jpeg';
}

async function tryJpegReencodeOnly(localUri: string): Promise<ImageManipulator.ImageResult | null> {
  try {
    return await ImageManipulator.manipulateAsync(localUri, [], {
      compress: OCR_JPEG_QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
    });
  } catch {
    return null;
  }
}

export type PreparedVisionImageOk = {
  dataUrl: string;
  /** Approximate decoded image size (for logging / debugging). */
  bytesApprox: number;
  originalMaxEdge: number;
  outputMaxEdge: number;
};

/**
 * Converts a local asset to a data URL for OpenAI `image_url`, using {@link prepareImageForOcr}
 * first. Falls back to a simple JPEG re-encode, then to the original file as base64 if needed.
 */
export async function prepareVisionImageForOpenAi(
  localUri: string,
): Promise<{ ok: true; value: PreparedVisionImageOk } | { ok: false; message: string }> {
  let originalDims: { width: number; height: number } | null = null;
  try {
    originalDims = await getImageSize(localUri);
  } catch {
    /* optional for logging; prepareImageForOcr will fail too if unreadable */
  }

  const prepared = await prepareImageForOcr(localUri);

  let uriToRead: string;
  let mustDelete: boolean;
  let origMax: number;
  let outMax: number;

  if (prepared.ok) {
    const v = prepared.value;
    uriToRead = v.uri;
    mustDelete = true;
    origMax = Math.max(v.originalWidth, v.originalHeight);
    outMax = Math.max(v.width, v.height);
  } else {
    if (__DEV__) {
      console.warn(`[vision] prepareImageForOcr failed (${prepared.message}), trying JPEG re-encode fallback`);
    }
    const fb = await tryJpegReencodeOnly(localUri);
    if (fb) {
      uriToRead = fb.uri;
      mustDelete = true;
      const od = originalDims ?? { width: fb.width, height: fb.height };
      origMax = Math.max(od.width, od.height);
      outMax = Math.max(fb.width, fb.height);
      if (__DEV__) {
        console.log(`[vision] JPEG fallback ${origMax}px max edge → ${outMax}px max edge`);
      }
    } else {
      uriToRead = localUri;
      mustDelete = false;
      if (originalDims) {
        origMax = Math.max(originalDims.width, originalDims.height);
        outMax = origMax;
      } else {
        origMax = 0;
        outMax = 0;
      }
      if (__DEV__) {
        console.warn('[vision] Using original file bytes for OpenAI (no temp JPEG)');
      }
    }
  }

  let base64: string;
  try {
    base64 = await FileSystem.readAsStringAsync(uriToRead, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch {
    if (mustDelete) {
      void FileSystem.deleteAsync(uriToRead, { idempotent: true }).catch(() => undefined);
    }
    return { ok: false, message: 'Could not read the processed image file.' };
  }

  if (mustDelete) {
    void FileSystem.deleteAsync(uriToRead, { idempotent: true }).catch(() => undefined);
  }

  const mime = uriToRead === localUri ? mimeForDataUrl(localUri) : 'image/jpeg';
  const dataUrl = `data:${mime};base64,${base64}`;
  const bytesApprox = approxBytesFromBase64(base64);

  if (__DEV__) {
    const kb = (bytesApprox / 1024).toFixed(0);
    console.log(`[vision] OpenAI image payload ~${kb} KB (base64, detail:low)`);
  }

  return {
    ok: true,
    value: {
      dataUrl,
      bytesApprox,
      originalMaxEdge: origMax,
      outputMaxEdge: outMax,
    },
  };
}
