import QRCode from 'qrcode';
import jsQR from 'jsqr';
import type { ShopSettings } from '../types/shop';

export const DEFAULT_PROMPTPAY_BASE_PAYLOAD =
  '00020101021229370016A0000006770101110113006688078698853037645802TH6304D7F8';

export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

interface TlvEntry {
  tag: string;
  value: string;
}

function parseTlvList(payload: string): TlvEntry[] {
  const entries: TlvEntry[] = [];
  let idx = 0;
  while (idx + 4 <= payload.length) {
    const tag = payload.slice(idx, idx + 2);
    const lenStr = payload.slice(idx + 2, idx + 4);
    const len = parseInt(lenStr, 10);
    if (Number.isNaN(len) || len < 0 || idx + 4 + len > payload.length) {
      break;
    }
    const value = payload.slice(idx + 4, idx + 4 + len);
    entries.push({ tag, value });
    idx += 4 + len;
  }
  return entries;
}

export function injectAmountIntoEmvPayload(
  basePayload: string,
  amount?: number,
): string | null {
  const clean = basePayload.trim();
  if (!clean.startsWith('000201')) return null;

  const parsed = parseTlvList(clean);
  if (parsed.length < 4) return null;

  const filtered = parsed.filter(
    (item) => item.tag !== '63' && item.tag !== '54',
  );

  // Set Point of Initiation Method (Tag 01): '12' for dynamic amount, '11' for static
  const hasAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
  const tag01Idx = filtered.findIndex((item) => item.tag === '01');
  const tag01Val = hasAmount ? '12' : '11';
  if (tag01Idx >= 0) {
    filtered[tag01Idx] = { tag: '01', value: tag01Val };
  } else {
    filtered.splice(1, 0, { tag: '01', value: tag01Val });
  }

  if (hasAmount) {
    const amountStr = amount!.toFixed(2);
    const insertIdx = filtered.findIndex((item) => item.tag === '58');
    const amountEntry: TlvEntry = { tag: '54', value: amountStr };
    if (insertIdx >= 0) {
      filtered.splice(insertIdx, 0, amountEntry);
    } else {
      filtered.push(amountEntry);
    }
  }

  const body = filtered.map((e) => formatTlv(e.tag, e.value)).join('') + '6304';
  const crc = crc16Ccitt(body);
  return `${body}${crc}`;
}

export function buildPromptPayPayloadFromTarget(
  rawTarget: string,
  amount?: number,
): string | null {
  const digits = rawTarget.replace(/[^0-9]/g, '');
  if (!digits) return null;

  let subTag = '';
  let formattedTarget = '';

  if (digits.length === 10 && digits.startsWith('0')) {
    subTag = '01';
    formattedTarget = `0066${digits.slice(1)}`;
  } else if (digits.length === 11 && digits.startsWith('66')) {
    subTag = '01';
    formattedTarget = `00${digits}`;
  } else if (digits.length === 13) {
    subTag = '02';
    formattedTarget = digits;
  } else if (digits.length === 15) {
    subTag = '03';
    formattedTarget = digits;
  } else {
    return null;
  }

  const merchantAccountInfo =
    formatTlv('00', 'A000000677010111') + formatTlv(subTag, formattedTarget);

  const hasAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;

  const parts = [
    formatTlv('00', '01'),
    formatTlv('01', hasAmount ? '12' : '11'),
    formatTlv('29', merchantAccountInfo),
    formatTlv('53', '764'),
  ];

  if (hasAmount) {
    parts.push(formatTlv('54', amount!.toFixed(2)));
  }

  parts.push(formatTlv('58', 'TH'));
  const body = parts.join('') + '6304';
  return `${body}${crc16Ccitt(body)}`;
}

export function resolveDynamicPromptPayPayload(
  shopSettings: ShopSettings,
  amount?: number,
): string | null {
  const numericTarget = (shopSettings.promptPayNumber || '').replace(
    /[^0-9]/g,
    '',
  );

  // If owner typed a complete unmasked phone/ID/e-wallet target, prioritize it
  const fromTarget = buildPromptPayPayloadFromTarget(numericTarget, amount);
  if (fromTarget) return fromTarget;

  // Otherwise use the decoded EMVCo base payload from the uploaded/default QR
  const baseEmv =
    shopSettings.promptPayBasePayload || DEFAULT_PROMPTPAY_BASE_PAYLOAD;
  return injectAmountIntoEmvPayload(baseEmv, amount);
}

export async function decodeQrPayloadFromImageSrc(
  src: string,
): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const maxDim = 900;
        const scale =
          Math.max(img.width, img.height) > maxDim
            ? maxDim / Math.max(img.width, img.height)
            : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const code = jsQR(imageData.data, w, h);
        resolve(code?.data || null);
      } catch {
        resolve(null);
      }
    };
    img.src = src;
  });
}

export async function renderPromptPayQrDataUrl(
  payload: string,
  width = 360,
): Promise<string> {
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#09090b',
      light: '#ffffff',
    },
  });
}

export async function renderPromptPayQrToCanvas(
  payload: string,
  size = 320,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, payload, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#09090b',
      light: '#ffffff',
    },
  });
  return canvas;
}
