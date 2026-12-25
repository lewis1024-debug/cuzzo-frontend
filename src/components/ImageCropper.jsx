import { useState, useCallback } from 'react';
import Cropper from 'react-easy-crop';
import { createPortal } from 'react-dom';

export default function ImageCropper({ imageSrc, onCancel, onCropDone }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const onCropComplete = useCallback((_, croppedPixels) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  const getCroppedImage = async () => {
    const image = new Image();
    image.src = imageSrc;
    await new Promise((res) => (image.onload = res));
    const canvas = document.createElement('canvas');
    canvas.width = croppedAreaPixels.width;
    canvas.height = croppedAreaPixels.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, croppedAreaPixels.x, croppedAreaPixels.y, croppedAreaPixels.width, croppedAreaPixels.height, 0, 0, croppedAreaPixels.width, croppedAreaPixels.height);
    canvas.toBlob((blob) => onCropDone(blob), 'image/jpeg', 0.9);
  };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: '#000', width: '100vw', height: '100dvh' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 100000, display: 'flex', justifyContent: 'space-between', padding: 16 }}>
        <button onClick={onCancel} style={{ padding: '10px 16px', borderRadius: 999, background: 'rgba(0,0,0,0.6)', color: '#fff', fontWeight: 600 }}>✕ Cancel</button>
        <button onClick={getCroppedImage} style={{ padding: '10px 20px', borderRadius: 999, background: '#ec4899', color: '#fff', fontWeight: 700 }}>Use this crop ✓</button>
      </div>

      <div style={{ position: 'absolute', inset: 0 }}>
        <Cropper image={imageSrc} crop={crop} zoom={zoom} aspect={3 / 4} onCropChange={setCrop} onCropComplete={onCropComplete} onZoomChange={setZoom} />
      </div>

      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 100000, padding: '16px 16px 24px', background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)' }}>
        <p style={{ textAlign: 'center', color: '#fff', fontSize: 14, marginBottom: 12 }}>Drag to position your face • Pinch / slide to zoom</p>
        <input type="range" min={1} max={3} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} style={{ width: '100%' }} />
      </div>
    </div>,
    document.body
  );
}