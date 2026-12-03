import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type { AutoDocument } from '../types';
import { DOC_TYPE_LABEL } from './documents';
import { filenameToken } from './vehicleId';

export const SHEET_WIDTH = 794;
export const SHEET_HEIGHT = 1123;

function filePart(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '').trim();
}

export function pdfFilename(doc: AutoDocument): string {
  const parts = [filePart(DOC_TYPE_LABEL[doc.type]), filePart(doc.number), filePart(filenameToken(doc.vehicle))].filter(Boolean);
  return `${parts.join('_')}.pdf`;
}

export async function downloadPdf(source: HTMLElement, filename: string): Promise<void> {
  await document.fonts.ready;
  const sandbox = document.createElement('div');
  sandbox.setAttribute('data-pdf-sandbox', 'true');
  sandbox.style.cssText = `position:fixed;left:0;top:0;width:${SHEET_WIDTH}px;background:#ffffff;z-index:20;`;
  const clone = source.cloneNode(true) as HTMLElement;
  sandbox.appendChild(clone);
  document.body.appendChild(sandbox);

  try {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const canvas = await html2canvas(clone, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
    });

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageWidth = 210;
    const pageHeight = 297;
    const imgWidth = pageWidth;
    const pxPerMm = canvas.width / pageWidth;
    const pageSlicePx = Math.floor(pageHeight * pxPerMm);
    let offset = 0;
    let page = 0;

    while (offset < canvas.height - 8 && page < 8) {
      const sliceHeight = Math.min(pageSlicePx, canvas.height - offset);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeight;
      const context = pageCanvas.getContext('2d');
      if (!context) throw new Error('Canvas niet beschikbaar');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      context.drawImage(canvas, 0, offset, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
      const image = pageCanvas.toDataURL('image/png');
      const sliceMm = sliceHeight / pxPerMm;
      if (page > 0) pdf.addPage();
      pdf.addImage(image, 'PNG', 0, 0, imgWidth, Math.min(sliceMm, pageHeight));
      offset += sliceHeight;
      page += 1;
      if (canvas.height - offset < 12) break;
    }

    pdf.save(filename);
  } finally {
    sandbox.remove();
  }
}
