import qrcode from 'qrcode-generator';

let utf8 = false;

function useUtf8() {
  if (utf8) return;
  qrcode.stringToBytes = (data: string) => Array.from(new TextEncoder().encode(data));
  utf8 = true;
}

/** Crisp black-on-white QR as a PNG data URL. Quiet zone is 4 modules. */
export function qrDataUrl(payload: string): string {
  useUtf8();
  const code = qrcode(0, 'M');
  code.addData(payload, 'Byte');
  code.make();
  const count = code.getModuleCount();
  const cell = 8;
  const margin = 4;
  const size = (count + margin * 2) * cell;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return '';
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.fillStyle = '#111111';
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (code.isDark(row, col)) context.fillRect((col + margin) * cell, (row + margin) * cell, cell, cell);
    }
  }
  return canvas.toDataURL('image/png');
}
