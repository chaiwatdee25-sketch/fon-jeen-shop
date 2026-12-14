import { useEffect, useState } from 'react';
import {
  Printer,
  X,
  FileText,
  Receipt,
  Download,
  FileDown,
  FileCheck2,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  DEFAULT_SHOP_SETTINGS,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  getQuotaDateDisplay,
  normalizeOrderItems,
} from '../data/menuData';
import type {
  DailyQuotaRecord,
  OrderRecord,
  ShopSettings,
} from '../types/shop';
import {
  renderPromptPayQrDataUrl,
  renderPromptPayQrToCanvas,
  resolveDynamicPromptPayPayload,
} from '../utils/promptPayQr';
import { resolveAssetUrl } from '../utils/assetUrl';

interface PrintableBillModalProps {
  orders: OrderRecord[];
  shopSettings: ShopSettings;
  quotasList: DailyQuotaRecord[];
  onClose: () => void;
}

type BillPaperMode = 'thermal_80mm' | 'slip_a5';

function getPaymentSummaryText(order: OrderRecord): string {
  const methodLabel =
    order.paymentMethod === 'promptpay_qr' ? 'โอน PromptPay QR' : 'เงินสดปลายทาง';
  const payStatusLabel =
    PAYMENT_STATUS_META[order.paymentStatus || 'unpaid'].label;
  return `${methodLabel} (${payStatusLabel})`;
}

function getDeliveryLabel(
  order: OrderRecord,
  settings: ShopSettings,
): string {
  if (order.deliveryFee === 0) {
    return `ส่งฟรี (${settings.addressText})`;
  }
  if (
    order.deliveryMethod === 'pickup' ||
    order.deliveryMethod === 'pickup_10'
  ) {
    return `นัดรับจุดใกล้เคียง (+${order.deliveryFee} บาท)`;
  }
  return `ค่าส่ง (${settings.addressText}) (+${order.deliveryFee} บาท)`;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const char of Array.from(para)) {
      const candidate = current + char;
      if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = char;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function renderOrderToCanvas(
  order: OrderRecord,
  settings: ShopSettings,
  quotasList: DailyQuotaRecord[],
): Promise<HTMLCanvasElement> {
  const width = 720;
  const padX = 44;
  const contentWidth = width - padX * 2;
  const lineItems = normalizeOrderItems(order);
  const dateInfo = getQuotaDateDisplay(order.deliveryDate, quotasList);
  const timeText =
    order.deliveryTimeLabel || dateInfo.timeWindow || settings.deliveryTimeWindow;
  const statusLabel = ORDER_STATUS_META[order.status].label;

  const promptPayPayload = resolveDynamicPromptPayPayload(
    settings,
    order.grandTotal,
  );
  const qrCanvas = promptPayPayload
    ? await renderPromptPayQrToCanvas(promptPayPayload, 220).catch(() => null)
    : null;

  const tempCanvas = document.createElement('canvas');
  const tCtx = tempCanvas.getContext('2d')!;
  tCtx.font = '500 22px "IBM Plex Sans Thai", sans-serif';
  const locLines = wrapCanvasText(tCtx, order.locationNote, contentWidth - 24);
  const noteLines = order.note
    ? wrapCanvasText(tCtx, `หมายเหตุ: ${order.note}`, contentWidth)
    : [];

  // Calculate dynamic height accurately
  let estimatedHeight = 460;
  estimatedHeight += locLines.length * 32 + 24;
  if (noteLines.length > 0) estimatedHeight += noteLines.length * 30 + 16;
  estimatedHeight += lineItems.length * 64;
  if (qrCanvas) estimatedHeight += 360;
  estimatedHeight += 210;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = estimatedHeight;
  const ctx = canvas.getContext('2d')!;

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, estimatedHeight);

  const drawDashedLine = (yPos: number) => {
    ctx.save();
    ctx.strokeStyle = '#a1a1aa';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(padX, yPos);
    ctx.lineTo(width - padX, yPos);
    ctx.stroke();
    ctx.restore();
  };

  let y = 54;

  // Shop header
  ctx.fillStyle = '#09090b';
  ctx.textAlign = 'center';
  ctx.font = '700 30px "Prompt", "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(settings.shopName, width / 2, y);
  y += 34;

  ctx.fillStyle = '#3f3f46';
  ctx.font = '400 20px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(`${settings.ownersName} · ${settings.addressText}`, width / 2, y);
  y += 30;

  ctx.fillStyle = '#18181b';
  ctx.font = '600 21px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(`โทร. ${settings.phoneDisplay}`, width / 2, y);
  y += 28;

  drawDashedLine(y);
  y += 36;

  // Order metadata
  const drawPair = (left: string, right: string, boldRight = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#52525b';
    ctx.font = '400 20px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(left, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#09090b';
    ctx.font = `${boldRight ? '700' : '500'} 20px "IBM Plex Sans Thai", sans-serif`;
    ctx.fillText(right, width - padX, y);
    y += 32;
  };

  drawPair('เลขที่บิล:', order.orderCode, true);
  drawPair('วันที่รับ:', dateInfo.shortLabel, true);
  drawPair('เวลาส่ง:', timeText, false);
  drawPair('สถานะ:', statusLabel, false);
  drawPair('ชำระเงิน:', getPaymentSummaryText(order), true);

  y += 4;
  drawDashedLine(y);
  y += 36;

  // Customer Details
  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 21px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('ข้อมูลผู้สั่ง / จุดจัดส่ง', padX, y);
  y += 34;

  drawPair('ชื่อผู้รับ:', order.customerName, true);
  drawPair('เบอร์โทร:', order.phone, true);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525b';
  ctx.font = '400 19px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('จุดส่ง / โลเคชัน:', padX, y);
  y += 14;

  const boxHeight = locLines.length * 32 + 22;
  ctx.fillStyle = '#fafafa';
  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 1.5;
  ctx.fillRect(padX, y, contentWidth, boxHeight);
  ctx.strokeRect(padX, y, contentWidth, boxHeight);

  ctx.fillStyle = '#09090b';
  ctx.font = '500 21px "IBM Plex Sans Thai", sans-serif';
  let boxY = y + 30;
  for (const line of locLines) {
    ctx.fillText(line, padX + 14, boxY);
    boxY += 32;
  }
  y += boxHeight + 24;

  if (noteLines.length > 0) {
    ctx.fillStyle = '#27272a';
    ctx.font = '500 19px "IBM Plex Sans Thai", sans-serif';
    for (const line of noteLines) {
      ctx.fillText(line, padX, y);
      y += 28;
    }
    y += 8;
  }

  drawDashedLine(y);
  y += 34;

  // Table header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525b';
  ctx.font = '600 19px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('รายการ', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText('จำนวน', width - padX - 130, y);
  ctx.fillText('ราคา', width - padX, y);
  y += 14;

  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();
  y += 30;

  for (const li of lineItems) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#09090b';
    ctx.font = '500 21px "IBM Plex Sans Thai", sans-serif';
    const itemTitle =
      li.name.length > 32 ? `${li.name.slice(0, 31)}…` : li.name;
    ctx.fillText(itemTitle, padX, y);

    ctx.textAlign = 'right';
    ctx.fillText(`×${li.quantity}`, width - padX - 130, y);
    ctx.font = '700 21px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(`${li.lineTotal} ฿`, width - padX, y);
    y += 26;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#71717a';
    ctx.font = '400 17px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(`(@ ${li.price} บาท/ชุด)`, padX, y);
    y += 34;
  }

  drawDashedLine(y);
  y += 34;

  drawPair(`ยอดรวมค่าอาหาร (${order.totalItems} ชุด)`, `${order.subtotal} บาท`);
  drawPair(
    getDeliveryLabel(order, settings),
    order.deliveryFee === 0 ? 'ฟรี (0 ฿)' : `${order.deliveryFee} บาท`,
  );

  y += 4;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();
  y += 38;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 26px "Prompt", "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('ยอดชำระสุทธิ', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(`${order.grandTotal} บาท`, width - padX, y);
  y += 34;

  drawDashedLine(y);
  y += 28;

  // Embedded PromptPay QR Code with exact bill amount
  if (qrCanvas) {
    const qrAccountName =
      settings.promptPayAccountName ||
      DEFAULT_SHOP_SETTINGS.promptPayAccountName ||
      settings.ownersName;
    const qrBankName =
      settings.promptPayBankName ||
      DEFAULT_SHOP_SETTINGS.promptPayBankName ||
      'PromptPay';
    const boxW = 370;
    const boxX = (width - boxW) / 2;
    const boxTop = y;
    const headerH = 38;
    const boxH = 320;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(boxX, boxTop, boxW, boxH);
    ctx.strokeRect(boxX, boxTop, boxW, boxH);

    ctx.fillStyle = '#113f67';
    ctx.fillRect(boxX, boxTop, boxW, headerH);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 17px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText('THAI QR PAYMENT · พร้อมเพย์', width / 2, boxTop + 25);

    ctx.drawImage(qrCanvas, (width - 196) / 2, boxTop + headerH + 12, 196, 196);

    ctx.fillStyle = order.paymentStatus === 'paid' ? '#047857' : '#92400e';
    ctx.font = '700 20px "IBM Plex Sans Thai", sans-serif';
    const qrCaption =
      order.paymentStatus === 'paid'
        ? `ยอดบิล ${order.grandTotal} บาท (ชำระเงินแล้ว)`
        : `สแกนจ่ายตามบิล: ${order.grandTotal} บาท`;
    ctx.fillText(qrCaption, width / 2, boxTop + headerH + 232);

    ctx.fillStyle = '#3f3f46';
    ctx.font = '500 16px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(
      `${qrAccountName} · ${qrBankName}`,
      width / 2,
      boxTop + headerH + 260,
    );

    y += boxH + 24;
    drawDashedLine(y);
    y += 30;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#52525b';
  ctx.font = '400 18px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('ทำสดใหม่ตามออเดอร์ · ขอบคุณที่อุดหนุนครับ', width / 2, y);
  y += 26;
  ctx.fillText(
    `ติดต่อร้าน โทร ${settings.phoneDisplay} (${settings.ownersName})`,
    width / 2,
    y,
  );

  // Crop final canvas to exact drawn height
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = width;
  finalCanvas.height = y + 36;
  const fCtx = finalCanvas.getContext('2d')!;
  fCtx.fillStyle = '#ffffff';
  fCtx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
  fCtx.drawImage(canvas, 0, 0);
  return finalCanvas;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function PrintableBillModal({
  orders,
  shopSettings,
  quotasList,
  onClose,
}: PrintableBillModalProps) {
  const [paperMode, setPaperMode] = useState<BillPaperMode>('thermal_80mm');
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    if (orders.length === 0) return;

    Promise.all(
      orders.map(async (order) => {
        const payload = resolveDynamicPromptPayPayload(
          shopSettings,
          order.grandTotal,
        );
        if (!payload) {
          return [
            order.id,
            resolveAssetUrl(
              shopSettings.promptPayQrUrl ||
                DEFAULT_SHOP_SETTINGS.promptPayQrUrl,
            ),
          ] as const;
        }
        try {
          const dataUrl = await renderPromptPayQrDataUrl(payload, 280);
          return [order.id, dataUrl] as const;
        } catch {
          return [
            order.id,
            resolveAssetUrl(
              shopSettings.promptPayQrUrl ||
                DEFAULT_SHOP_SETTINGS.promptPayQrUrl,
            ),
          ] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const [id, url] of entries) {
        if (url) next[id] = url;
      }
      setQrMap(next);
    });

    return () => {
      active = false;
    };
  }, [orders, shopSettings]);

  if (orders.length === 0) return null;

  const qrAccountName =
    shopSettings.promptPayAccountName ||
    DEFAULT_SHOP_SETTINGS.promptPayAccountName ||
    shopSettings.ownersName;
  const qrBankName =
    shopSettings.promptPayBankName ||
    DEFAULT_SHOP_SETTINGS.promptPayBankName ||
    'PromptPay';

  const handlePrint = () => {
    const isInIframe = window.self !== window.top;
    try {
      window.print();
      if (isInIframe) {
        setExportMessage(
          'หากหน้าต่างพิมพ์ไม่เด้งขึ้นในหน้าพรีวิวนี้ กรุณากด "บันทึกรูปบิล (.PNG)" หรือ "โหลดไฟล์พิมพ์ (.HTML)" ด้านข้างครับ',
        );
      }
    } catch {
      setExportMessage(
        'เบราว์เซอร์บล็อกการสั่งพิมพ์ในกรอบพรีวิว กรุณากด "บันทึกรูปบิล (.PNG)" หรือ "โหลดไฟล์พิมพ์ (.HTML)" ครับ',
      );
    }
  };

  const handleDownloadPng = async () => {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      const canvases = await Promise.all(
        orders.map((order) =>
          renderOrderToCanvas(order, shopSettings, quotasList),
        ),
      );
      let outputCanvas: HTMLCanvasElement;
      if (canvases.length === 1) {
        outputCanvas = canvases[0];
      } else {
        const gap = 24;
        const totalHeight =
          canvases.reduce((sum, c) => sum + c.height, 0) +
          gap * (canvases.length - 1);
        outputCanvas = document.createElement('canvas');
        outputCanvas.width = canvases[0].width;
        outputCanvas.height = totalHeight;
        const ctx = outputCanvas.getContext('2d')!;
        ctx.fillStyle = '#e4e4e7';
        ctx.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
        let offsetY = 0;
        for (const c of canvases) {
          ctx.drawImage(c, 0, offsetY);
          offsetY += c.height + gap;
        }
      }
      const dataUrl = outputCanvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download =
        orders.length === 1
          ? `bill-${orders[0].orderCode}.png`
          : `bills-batch-${orders.length}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setExportMessage('ดาวน์โหลดรูปบิล (.PNG) เรียบร้อยแล้ว');
    } catch {
      setExportMessage('ไม่สามารถสร้างรูปบิลได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleDownloadPdf = async () => {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      const canvases = await Promise.all(
        orders.map((order) =>
          renderOrderToCanvas(order, shopSettings, quotasList),
        ),
      );

      if (paperMode === 'thermal_80mm') {
        const pageWidthMm = 80;
        const firstCanvas = canvases[0];
        const firstHeightMm = Math.max(
          90,
          (firstCanvas.height / firstCanvas.width) * pageWidthMm,
        );
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: [pageWidthMm, firstHeightMm],
        });

        canvases.forEach((canvas, idx) => {
          const heightMm = (canvas.height / canvas.width) * pageWidthMm;
          if (idx > 0) {
            pdf.addPage([pageWidthMm, Math.max(90, heightMm)], 'portrait');
          }
          const imgData = canvas.toDataURL('image/jpeg', 0.96);
          pdf.addImage(imgData, 'JPEG', 0, 0, pageWidthMm, heightMm);
        });

        pdf.save(
          orders.length === 1
            ? `bill-${orders[0].orderCode}.pdf`
            : `bills-batch-${orders.length}.pdf`,
        );
      } else {
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a5',
        });
        const pageWidthMm = 148;
        const pageHeightMm = 210;
        const marginMm = 10;
        const maxDrawWidth = pageWidthMm - marginMm * 2;
        const maxDrawHeight = pageHeightMm - marginMm * 2;

        canvases.forEach((canvas, idx) => {
          if (idx > 0) {
            pdf.addPage('a5', 'portrait');
          }
          const ratio = canvas.height / canvas.width;
          let drawW = maxDrawWidth;
          let drawH = drawW * ratio;
          if (drawH > maxDrawHeight) {
            drawH = maxDrawHeight;
            drawW = drawH / ratio;
          }
          const offsetX = (pageWidthMm - drawW) / 2;
          const imgData = canvas.toDataURL('image/jpeg', 0.96);
          pdf.addImage(imgData, 'JPEG', offsetX, marginMm, drawW, drawH);
        });

        pdf.save(
          orders.length === 1
            ? `bill-${orders[0].orderCode}-A5.pdf`
            : `bills-batch-${orders.length}-A5.pdf`,
        );
      }

      setExportMessage('ดาวน์โหลดไฟล์บิล (.PDF) เรียบร้อยแล้ว');
    } catch {
      setExportMessage('ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleDownloadPrintableHtml = async () => {
    const billWidth = paperMode === 'thermal_80mm' ? '80mm' : '148mm';
    const resolvedQrUrls = await Promise.all(
      orders.map(async (order) => {
        if (qrMap[order.id]) return qrMap[order.id];
        const payload = resolveDynamicPromptPayPayload(
          shopSettings,
          order.grandTotal,
        );
        if (!payload) {
          return resolveAssetUrl(
            shopSettings.promptPayQrUrl ||
              DEFAULT_SHOP_SETTINGS.promptPayQrUrl,
          );
        }
        return renderPromptPayQrDataUrl(payload, 280).catch(() => '');
      }),
    );

    const blocksHtml = orders
      .map((order, idx) => {
        const dateInfo = getQuotaDateDisplay(order.deliveryDate, quotasList);
        const timeText =
          order.deliveryTimeLabel ||
          dateInfo.timeWindow ||
          shopSettings.deliveryTimeWindow;
        const lineItems = normalizeOrderItems(order);
        const rowsHtml = lineItems
          .map(
            (li) => `
          <tr>
            <td>
              <div>${escapeHtml(li.name)}</div>
              <div class="sub">(@ ${li.price} บาท)</div>
            </td>
            <td class="num">×${li.quantity}</td>
            <td class="num bold">${li.lineTotal} ฿</td>
          </tr>`,
          )
          .join('');
        const breakClass = idx < orders.length - 1 ? 'page-break' : '';
        const orderQrUrl = resolvedQrUrls[idx];
        const qrSectionHtml = orderQrUrl
          ? `
          <div class="dashed-top py center">
            <div class="qr-card">
              <div class="qr-head">THAI QR PAYMENT · พร้อมเพย์</div>
              <img src="${orderQrUrl}" alt="PromptPay QR" class="qr-img" />
              <div class="qr-amt">${
                order.paymentStatus === 'paid'
                  ? `ยอดบิล ${order.grandTotal} บาท (ชำระแล้ว)`
                  : `สแกนจ่ายตามบิล: ${order.grandTotal} บาท`
              }</div>
              <div class="sub">${escapeHtml(qrAccountName)} · ${escapeHtml(qrBankName)}</div>
            </div>
          </div>`
          : '';

        return `
        <article class="bill ${breakClass}">
          <div class="center dashed-bottom pb">
            <h1>${escapeHtml(shopSettings.shopName)}</h1>
            <p>${escapeHtml(shopSettings.ownersName)} · ${escapeHtml(shopSettings.addressText)}</p>
            <p class="bold">โทร. ${escapeHtml(shopSettings.phoneDisplay)}</p>
          </div>
          <div class="dashed-bottom py meta">
            <div class="row"><span>เลขที่บิล:</span><span class="bold mono">${escapeHtml(order.orderCode)}</span></div>
            <div class="row"><span>วันที่จัดส่ง:</span><span class="bold">${escapeHtml(dateInfo.shortLabel)}</span></div>
            <div class="row"><span>เวลาส่ง:</span><span>${escapeHtml(timeText)}</span></div>
            <div class="row"><span>สถานะ:</span><span>${escapeHtml(ORDER_STATUS_META[order.status].label)}</span></div>
            <div class="row"><span>ชำระเงิน:</span><span class="bold">${escapeHtml(getPaymentSummaryText(order))}</span></div>
          </div>
          <div class="dashed-bottom py meta">
            <div class="bold" style="margin-bottom:4px">ข้อมูลผู้สั่ง / จุดจัดส่ง</div>
            <div class="row"><span>ชื่อผู้รับ:</span><span class="bold">${escapeHtml(order.customerName)}</span></div>
            <div class="row"><span>เบอร์โทร:</span><span class="bold">${escapeHtml(order.phone)}</span></div>
            <div class="loc-box">${escapeHtml(order.locationNote)}</div>
            ${order.note ? `<div class="sub" style="margin-top:4px">หมายเหตุ: ${escapeHtml(order.note)}</div>` : ''}
          </div>
          <div class="dashed-bottom py">
            <table>
              <thead>
                <tr><th>รายการ</th><th class="num">จำนวน</th><th class="num">ราคา</th></tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          <div class="py meta">
            <div class="row"><span>ยอดรวมค่าอาหาร (${order.totalItems} ชุด)</span><span>${order.subtotal} บาท</span></div>
            <div class="row"><span>${escapeHtml(getDeliveryLabel(order, shopSettings))}</span><span>${order.deliveryFee === 0 ? 'ฟรี (0 ฿)' : `${order.deliveryFee} บาท`}</span></div>
            <div class="row grand"><span>ยอดชำระสุทธิ</span><span>${order.grandTotal} บาท</span></div>
          </div>
          ${qrSectionHtml}
          <div class="center dashed-top pt sub">
            <p>ทำสดใหม่ตามออเดอร์ · ขอบคุณที่อุดหนุนครับ</p>
            <p>โทร ${escapeHtml(shopSettings.phoneDisplay)} (${escapeHtml(shopSettings.ownersName)})</p>
          </div>
        </article>`;
      })
      .join('');

    const htmlDoc = `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>บิลคำสั่งซื้อ - ${escapeHtml(shopSettings.shopName)}</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { margin: 6mm; }
    body { font-family: "IBM Plex Sans Thai", sans-serif; color: #000; background: #fff; margin: 0; padding: 16px; }
    .bill { width: 100%; max-width: ${billWidth}; margin: 0 auto 24px auto; border: 1px solid #000; padding: 14px; box-sizing: border-box; }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .mono { font-family: monospace; }
    .sub { font-size: 11px; color: #333; }
    .pb { padding-bottom: 10px; }
    .pt { padding-top: 10px; }
    .py { padding: 10px 0; }
    .dashed-bottom { border-bottom: 1px dashed #666; }
    .dashed-top { border-top: 1px dashed #666; }
    h1 { font-size: 16px; margin: 0 0 4px 0; }
    p { margin: 2px 0; font-size: 12px; }
    .meta { font-size: 12px; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 3px 0; }
    .loc-box { border: 1px solid #888; padding: 6px; margin-top: 4px; font-size: 12px; font-weight: 500; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { text-align: left; border-bottom: 1px solid #999; padding-bottom: 4px; }
    td { padding: 5px 0; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .grand { border-top: 2px solid #000; padding-top: 6px; margin-top: 6px; font-size: 15px; font-weight: 700; }
    .qr-card { border: 1px solid #999; padding-bottom: 8px; max-width: 210px; margin: 0 auto; }
    .qr-head { background: #113f67; color: #fff; font-size: 11px; font-weight: 700; padding: 4px 6px; }
    .qr-img { width: 132px; height: 132px; display: block; margin: 8px auto 4px auto; }
    .qr-amt { font-size: 13px; font-weight: 700; color: #92400e; margin-bottom: 2px; }
    .page-break { page-break-after: always; }
    @media print { body { padding: 0; } .no-print { display: none; } .qr-head { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="no-print center" style="margin-bottom:12px;">
    <button onclick="window.print()" style="padding:8px 16px;font-size:14px;cursor:pointer;">กดพิมพ์บิลทันที</button>
  </div>
  ${blocksHtml}
  <script>window.addEventListener('load', () => { setTimeout(() => window.print(), 300); });</script>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      orders.length === 1
        ? `bill-${orders[0].orderCode}.html`
        : `bills-batch-${orders.length}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExportMessage('โหลดไฟล์พิมพ์ (.HTML) แล้ว — เปิดไฟล์เพื่อสั่งพิมพ์ได้เลยครับ');
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-zinc-950/55 backdrop-blur-[2px] flex flex-col print:static print:inset-auto print:bg-white print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="ตัวอย่างก่อนพิมพ์บิลลูกค้า"
    >
      {/* Screen-only Toolbar */}
      <div className="bg-white border-b border-zinc-200 px-4 sm:px-6 py-3 space-y-2 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900">
              ตัวอย่างบิลพร้อมพิมพ์ ({orders.length} ใบ)
            </h2>

            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
              <button
                type="button"
                onClick={() => setPaperMode('thermal_80mm')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  paperMode === 'thermal_80mm'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>สลิป 80 มม.</span>
              </button>
              <button
                type="button"
                onClick={() => setPaperMode('slip_a5')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  paperMode === 'slip_a5'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>ใบปะหน้าจัดส่ง</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 transition-colors cursor-pointer min-h-[40px]"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>ดาวน์โหลดบิล (.PDF)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer min-h-[40px]"
            >
              <Download className="w-4 h-4" />
              <span>บันทึกรูปบิล (.PNG)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPrintableHtml}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer min-h-[40px]"
            >
              <FileDown className="w-4 h-4 text-amber-700" />
              <span>ไฟล์พิมพ์ (.HTML)</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer min-h-[40px]"
            >
              <Printer className="w-4 h-4" />
              <span>สั่งพิมพ์</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างพิมพ์บิล"
              className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {exportMessage && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            {exportMessage}
          </p>
        )}
      </div>

      {/* Scrollable Preview Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 print:overflow-visible print:p-0">
        <div
          className={`mx-auto space-y-6 print:space-y-0 ${
            paperMode === 'thermal_80mm'
              ? 'max-w-[360px] print:max-w-[80mm]'
              : 'max-w-[640px] print:max-w-full'
          }`}
        >
          {orders.map((order, idx) => {
            const dateInfo = getQuotaDateDisplay(order.deliveryDate, quotasList);
            const timeText =
              order.deliveryTimeLabel ||
              dateInfo.timeWindow ||
              shopSettings.deliveryTimeWindow;
            const statusLabel = ORDER_STATUS_META[order.status].label;
            const lineItems = normalizeOrderItems(order);
            const isLast = idx === orders.length - 1;

            return (
              <article
                key={order.id}
                className={`bg-white text-zinc-950 border border-zinc-300 rounded-xl p-5 sm:p-6 print:border-zinc-800 print:rounded-none print:p-4 ${
                  !isLast ? 'print:break-after-page print:mb-6' : ''
                }`}
              >
                {/* Receipt Header */}
                <div className="text-center pb-3 border-b border-dashed border-zinc-400 space-y-1">
                  <p className="font-display text-base font-bold text-zinc-950">
                    {shopSettings.shopName}
                  </p>
                  <p className="text-xs text-zinc-700">
                    {shopSettings.ownersName} · {shopSettings.addressText}
                  </p>
                  <p className="text-xs font-medium text-zinc-800 tabular-nums">
                    โทร. {shopSettings.phoneDisplay}
                  </p>
                </div>

                {/* Order Meta */}
                <div className="py-3 border-b border-dashed border-zinc-400 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600">เลขที่บิล:</span>
                    <span className="font-mono font-bold text-zinc-950 tabular-nums">
                      {order.orderCode}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600">วันที่จัดส่ง:</span>
                    <span className="font-semibold text-zinc-950 text-right">
                      {dateInfo.shortLabel}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600">เวลาส่ง:</span>
                    <span className="font-medium text-zinc-950 text-right">
                      {timeText}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600">สถานะ:</span>
                    <span className="font-medium text-zinc-900">
                      {statusLabel}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600">ชำระเงิน:</span>
                    <span className="font-semibold text-zinc-950 text-right">
                      {getPaymentSummaryText(order)}
                    </span>
                  </div>
                </div>

                {/* Customer Info Block */}
                <div className="py-3 border-b border-dashed border-zinc-400 space-y-1.5 text-xs">
                  <p className="font-bold text-zinc-950">
                    ข้อมูลผู้สั่ง / จุดจัดส่ง
                  </p>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600 shrink-0">ชื่อผู้รับ:</span>
                    <span className="font-semibold text-zinc-950 text-right">
                      {order.customerName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600 shrink-0">เบอร์โทร:</span>
                    <span className="font-semibold text-zinc-950 tabular-nums text-right">
                      {order.phone}
                    </span>
                  </div>
                  <div className="space-y-0.5 pt-0.5">
                    <span className="text-zinc-600 block">จุดส่ง / โลเคชัน:</span>
                    <p className="font-medium text-zinc-950 leading-snug bg-zinc-50 border border-zinc-200 rounded p-2 print:bg-white print:border-zinc-400">
                      {order.locationNote}
                    </p>
                  </div>
                  {order.note && (
                    <div className="space-y-0.5 pt-0.5">
                      <span className="text-zinc-600 block">หมายเหตุ:</span>
                      <p className="font-medium text-zinc-900 leading-snug">
                        {order.note}
                      </p>
                    </div>
                  )}
                </div>

                {/* Line Items Table */}
                <div className="py-3 border-b border-dashed border-zinc-400">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-zinc-600 border-b border-zinc-300">
                        <th className="text-left font-medium pb-1.5">รายการ</th>
                        <th className="text-right font-medium pb-1.5 w-12">จำนวน</th>
                        <th className="text-right font-medium pb-1.5 w-16">ราคา</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 print:divide-zinc-300">
                      {lineItems.map((li) => (
                        <tr key={li.itemId}>
                          <td className="py-1.5 pr-2 text-zinc-950">
                            {li.name}
                            <span className="block text-[11px] text-zinc-500 tabular-nums">
                              (@ {li.price} บาท)
                            </span>
                          </td>
                          <td className="py-1.5 text-right tabular-nums text-zinc-900 align-top">
                            ×{li.quantity}
                          </td>
                          <td className="py-1.5 text-right font-semibold tabular-nums text-zinc-950 align-top">
                            {li.lineTotal} ฿
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="py-3 space-y-1.5 text-xs">
                  <div className="flex justify-between text-zinc-700">
                    <span>ยอดรวมค่าอาหาร ({order.totalItems} ชุด)</span>
                    <span className="font-medium tabular-nums text-zinc-950">
                      {order.subtotal} บาท
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-700 gap-2">
                    <span>{getDeliveryLabel(order, shopSettings)}</span>
                    <span className="font-medium tabular-nums text-zinc-950 shrink-0">
                      {order.deliveryFee === 0
                        ? 'ฟรี (0 ฿)'
                        : `${order.deliveryFee} บาท`}
                    </span>
                  </div>
                  <div className="pt-2 mt-1 border-t border-zinc-900 flex justify-between items-baseline text-sm font-bold text-zinc-950">
                    <span>ยอดชำระสุทธิ</span>
                    <span className="text-base tabular-nums">
                      {order.grandTotal} บาท
                    </span>
                  </div>
                </div>

                {/* Embedded Exact-Amount PromptPay QR inside Bill */}
                {qrMap[order.id] && (
                  <div className="py-3 border-t border-dashed border-zinc-400 flex justify-center">
                    <div className="w-48 border border-zinc-300 rounded-lg overflow-hidden bg-white text-center print:border-zinc-700">
                      <div className="bg-[#113f67] text-white text-[10px] font-bold py-1 px-2 tracking-wide print:[print-color-adjust:exact]">
                        THAI QR PAYMENT · พร้อมเพย์
                      </div>
                      <div className="p-2 space-y-1">
                        <img
                          src={qrMap[order.id]}
                          alt={`PromptPay QR ยอด ${order.grandTotal} บาท`}
                          className="w-32 h-32 mx-auto object-contain"
                        />
                        <p
                          className={`text-xs font-bold tabular-nums ${
                            order.paymentStatus === 'paid'
                              ? 'text-emerald-700'
                              : 'text-amber-800'
                          }`}
                        >
                          {order.paymentStatus === 'paid'
                            ? `ยอดบิล ${order.grandTotal} บาท (ชำระแล้ว)`
                            : `สแกนจ่ายตามบิล: ${order.grandTotal} บาท`}
                        </p>
                        <p className="text-[10px] text-zinc-600 leading-tight">
                          {qrAccountName} · {qrBankName}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Receipt Footer */}
                <div className="pt-3 border-t border-dashed border-zinc-400 text-center text-[11px] text-zinc-600 space-y-0.5">
                  <p>ทำสดใหม่ตามออเดอร์ · ขอบคุณที่อุดหนุนครับ</p>
                  <p className="tabular-nums">
                    ติดต่อร้าน โทร {shopSettings.phoneDisplay} ({shopSettings.ownersName})
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
