import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';

/** Max width (px) for images sent to OCR / OpenAI Vision — never upscale smaller images. */
export const OCR_MAX_WIDTH_PX = 1200;

/** JPEG quality for OCR pipeline output (0–1). */
export const OCR_JPEG_QUALITY = 0.7;

export type PreparedImageForOcr = {
  /** Local `file://` URI of the encoded JPEG (temporary; caller may delete after use). */
  uri: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  originalFileSize?: number;
  processedFileSize?: number;
};

export type PrepareImageForOcrResult =
  | { ok: true; value: PreparedImageForOcr }
  | { ok: false; message: string };

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (err) => reject(err instanceof Error ? err : new Error('getSize failed')),
    );
  });
}

async function fileSizeIfAvailable(uri: string): Promise<number | undefined> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      return info.size;
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

/**
 * Resizes to max width {@link OCR_MAX_WIDTH_PX} (preserving aspect ratio), encodes JPEG at
 * {@link OCR_JPEG_QUALITY}. Does not upscale when already narrower than the cap.
 */
export async function prepareImageForOcr(
  localUri: string,
  options?: { maxWidth?: number; jpegQuality?: number },
): Promise<PrepareImageForOcrResult> {
  const maxWidth = options?.maxWidth ?? OCR_MAX_WIDTH_PX;
  const jpegQuality = options?.jpegQuality ?? OCR_JPEG_QUALITY;

  let originalWidth: number;
  let originalHeight: number;
  try {
    ({ width: originalWidth, height: originalHeight } = await getImageSize(localUri));
  } catch {
    return { ok: false, message: 'Could not read image dimensions.' };
  }

  const originalFileSize = await fileSizeIfAvailable(localUri);

  const actions: ImageManipulator.Action[] = [];
  if (originalWidth > maxWidth) {
    actions.push({ resize: { width: maxWidth } });
  }

  let result: ImageManipulator.ImageResult;
  try {
    result = await ImageManipulator.manipulateAsync(localUri, actions, {
      compress: jpegQuality,
      format: ImageManipulator.SaveFormat.JPEG,
    });
  } catch {
    return { ok: false, message: 'Could not encode image as JPEG.' };
  }

  const processedFileSize = await fileSizeIfAvailable(result.uri);

  const value: PreparedImageForOcr = {
    uri: result.uri,
    width: result.width,
    height: result.height,
    originalWidth,
    originalHeight,
    originalFileSize,
    processedFileSize,
  };

  if (__DEV__) {
    const oSize = originalFileSize !== undefined ? `${(originalFileSize / 1024).toFixed(1)} KB` : '?';
    const pSize = processedFileSize !== undefined ? `${(processedFileSize / 1024).toFixed(1)} KB` : '?';
    console.log(
      `[prepareImageForOcr] ${originalWidth}×${originalHeight} (${oSize}) → ${result.width}×${result.height} (${pSize})`,
    );
  }

  return { ok: true, value };
}
