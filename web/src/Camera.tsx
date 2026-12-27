import { useRef, useState, useEffect } from 'react';
import { Camera as CameraIcon } from 'lucide-react';
import { takePhoto } from './photo';
import type { Photo } from './model';

export function Camera({
  onChange,
  fail,
  onBusy,
}: {
  onChange: (p: Photo) => void;
  fail: (s: string) => void;
  onBusy: (b: boolean) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [active, open] = useState(false);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled || !video.current) {
          stop();
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
      } catch {
        if (!cancelled) {
          fail('Camera unavailable. Check browser permission or choose a photo.');
          open(false);
          onBusy(false);
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [active, fail, onBusy]);
  if (!active)
    return (
      <button
        type="button"
        className="cameraBtn secondary"
        onClick={() => {
          fail('');
          open(true);
          onBusy(true);
        }}
      >
        <CameraIcon />
        Use camera
      </button>
    );
  return (
    <div className="cameraLive">
      <video muted playsInline ref={video} />
      <div className="actions">
        <button
          className="secondary"
          type="button"
          onClick={() => {
            open(false);
            onBusy(false);
          }}
        >
          Cancel
        </button>
        <button
          className="primary"
          type="button"
          onClick={() => {
            try {
              const shot = takePhoto(video.current!);
              fail('');
              onChange(shot);
              onBusy(false);
              open(false);
            } catch (e) {
              fail((e as Error).message);
            }
          }}
        >
          <CameraIcon />
          Capture
        </button>
      </div>
    </div>
  );
}
