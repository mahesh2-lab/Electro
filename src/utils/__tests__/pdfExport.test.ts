import { describe, expect, it } from 'vitest';
import { buildPdfFromJpeg } from '../pdfExport';

describe('buildPdfFromJpeg', () => {
  it('generates a valid single-page landscape PDF container', () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildPdfFromJpeg(fakeJpeg, 1960, 1360);
    const text = new TextDecoder('latin1').decode(pdf);

    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 792 612]');
    expect(text).toContain('/Width 1960 /Height 1360');
    expect(text).toContain('/Filter /DCTDecode');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});
