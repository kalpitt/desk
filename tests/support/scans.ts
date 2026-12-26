// The three picture formats scanners write that a browser cannot read by itself, as one-picture PDF pages. Each picture
// is one plain colour, so a test can tell it from a page that came out blank. Made up here (AGENTS.md rule 3).
import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';

const bytes = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'));

const PICTURES = [
  // 64 x 64 black, fax (CCITT group 4): what office scanners write for black-and-white pages.
  {
    dict: { Width: 64, Height: 64, BitsPerComponent: 1, ColorSpace: 'DeviceGray', Filter: 'CCITTFaxDecode', DecodeParms: { K: -1, Columns: 64, Rows: 64, BlackIs1: true } },
    data: bytes('ffffffffffffffff001001'),
  },
  // 64 x 64 black, JBIG2.
  {
    dict: { Width: 64, Height: 64, BitsPerComponent: 1, ColorSpace: 'DeviceGray', Filter: 'JBIG2Decode' },
    data: bytes(
      '000000003000010000001300000040000000400000000000000000000000000000012600010000002900000040000000400000000000000000000126a0786ffffffffffffffffffffffffffffffff8008008',
    ),
  },
  // 32 x 32 red, JPEG 2000.
  {
    dict: { Width: 32, Height: 32, BitsPerComponent: 8, ColorSpace: 'DeviceRGB', Filter: 'JPXDecode' },
    data: bytes(
      '0000000c6a5020200d0a870a00000014667479706a703220000000006a7032200000002d6a703268000000166968647200000020000000200003070700000000000f636f6c7201000000000010000000b06a703263ff4fff51002f000000000020000000200000000000000000000000200000002000000000000000000003070101070101070101ff52000c00000001000504040001ff5c00134040484850484850484850484850484850ff640025000143726561746564206279204f70656e4a5045472076657273696f6e20322e352e34ff90000a0000000000290001ff93cfb40400df800807df800807808080808080808080808080808080ffd9',
    ),
  },
];

/** Three pages of 300 x 400 points, each covered by one scanned picture: black fax, black JBIG2, red JPEG 2000. */
export async function makeScans(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const { dict, data } of PICTURES) {
    const page = doc.addPage([300, 400]);
    const image = doc.context.register(PDFRawStream.of(doc.context.obj({ Type: 'XObject', Subtype: 'Image', ...dict }), data));
    page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: { Scan: image } }));
    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream('q 300 0 0 400 0 0 cm /Scan Do Q')));
  }
  return doc.save();
}
