import { triggerBlobDownload } from './dom';

/**
 * Minimal pure-TypeScript 1-page Landscape PDF generator wrapping a high-DPI JPEG
 * rendered from an SVG element. Avoids external PDF dependencies while producing
 * a valid downloadable `.pdf` document cleanly offline.
 */

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** Build a valid single-page 11x8.5 in Landscape PDF embedding the given JPEG bytes. */
export function buildPdfFromJpeg(
  jpegBytes: Uint8Array,
  imgWidth: number,
  imgHeight: number
): Uint8Array {
  const enc = new TextEncoder();
  // US Letter Landscape in PDF points (72 pt/in)
  const pageW = 792;
  const pageH = 612;
  const margin = 18;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const scale = Math.min(availW / imgWidth, availH / imgHeight);
  const drawW = (imgWidth * scale).toFixed(2);
  const drawH = (imgHeight * scale).toFixed(2);
  const drawX = ((pageW - imgWidth * scale) / 2).toFixed(2);
  const drawY = ((pageH - imgHeight * scale) / 2).toFixed(2);

  const contentStream = `q ${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm /Im0 Do Q\n`;

  const header = enc.encode('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
  const obj1 = enc.encode('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const obj2 = enc.encode('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  const obj3 = enc.encode(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`
  );
  const obj4 = enc.encode(
    `4 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );
  const obj5Head = enc.encode(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  const obj5Tail = enc.encode('\nendstream\nendobj\n');

  const objects = [
    obj1,
    obj2,
    obj3,
    obj4,
    concatBytes([obj5Head, jpegBytes, obj5Tail]),
  ];

  const offsets: number[] = [];
  let cursor = header.length;
  for (const obj of objects) {
    offsets.push(cursor);
    cursor += obj.length;
  }

  const xrefLines = [
    `xref\n0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.map((off) => `${String(off).padStart(10, '0')} 00000 n \n`),
  ];
  const xref = enc.encode(xrefLines.join(''));
  const trailer = enc.encode(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF`
  );

  return concatBytes([header, ...objects, xref, trailer]);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function serializeSvgBlob(
  svgElement: SVGSVGElement,
  width: number,
  height: number
): Blob {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const svgText = new XMLSerializer().serializeToString(clone);
  return new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
}

/** Rasterize an SVG element at 2x resolution into a downloadable PDF file. */
export async function downloadSvgAsPdf(
  svgElement: SVGSVGElement,
  filename: string,
  width = 1960,
  height = 1360
): Promise<void> {
  const svgUrl = URL.createObjectURL(serializeSvgBlob(svgElement, width, height));

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to render schematic SVG for PDF export'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const base64 = canvas.toDataURL('image/jpeg', 0.95).split(',')[1] ?? '';
    const pdfBytes = buildPdfFromJpeg(base64ToBytes(base64), width, height);
    const outName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    triggerBlobDownload(new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }), outName);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export function downloadSvgFile(
  svgElement: SVGSVGElement,
  filename: string,
  width = 1960,
  height = 1360
): void {
  const outName = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  triggerBlobDownload(serializeSvgBlob(svgElement, width, height), outName);
}
