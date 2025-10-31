import QRCode from "qrcode";
import { nanoid } from "nanoid";

export async function generateQRCode(data: string): Promise<string> {
  try {
    // Generate QR code as data URL
    const qrCodeDataUrl = await QRCode.toDataURL(data, {
      errorCorrectionLevel: "H",
      type: "image/png",
      margin: 1,
      width: 300,
    });
    return qrCodeDataUrl;
  } catch (error) {
    console.error("Error generating QR code:", error);
    throw new Error("Failed to generate QR code");
  }
}

export function generateUniqueQRData(childId: string): string {
  // Create a unique QR code string for each child
  const uniqueId = nanoid(10);
  return `SCHOOL_CHECKIN:${childId}:${uniqueId}`;
}

export async function generateChildQRCode(childId: string): Promise<{ qrCode: string; qrData: string }> {
  const qrData = generateUniqueQRData(childId);
  const qrCode = await generateQRCode(qrData);
  return { qrCode, qrData };
}
