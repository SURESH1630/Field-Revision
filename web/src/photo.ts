import { makeId, stamp } from './model';
export async function capture(file: File) {
  const selected = stamp();
  if (file.size > 26_000_000) throw Error('Choose a photo smaller than 26 MB.');
  const img = await createImageBitmap(file).catch(() => {
    throw Error('Choose a readable JPEG, PNG or WebP image.');
  });
  try {
    return encode(img, img.width, img.height, selected, 'upload');
  } finally {
    img.close();
  }
}
export function takePhoto(video: HTMLVideoElement) {
  if (!video.videoWidth) throw Error('Wait for the camera to start.');
  return encode(video, video.videoWidth, video.videoHeight, stamp(), 'camera');
}
function encode(
  img: CanvasImageSource,
  width: number,
  height: number,
  photoAt: string,
  origin: 'upload' | 'camera',
) {
  const scale = Math.min(1, 1440 / Math.max(width, height));
  const sheet = document.createElement('canvas');
  sheet.width = Math.max(1, Math.round(width * scale));
  sheet.height = Math.max(1, Math.round(height * scale));
  const ctx = sheet.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.drawImage(img, 0, 0, sheet.width, sheet.height);

  for (const quality of [0.84, 0.69, 0.5]) {
    const data = sheet.toDataURL('image/jpeg', quality).split(',')[1];
    if (data && data.length <= 1800000) return { photoId: makeId(), photoAt, origin, data };
  }
  throw Error('Try a smaller image.');
}
