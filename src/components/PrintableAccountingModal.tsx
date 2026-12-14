import { useState } from 'react';
import {
  Printer,
  X,
  FileSpreadsheet,
  FileText,
  Receipt,
  Download,
  FileDown,
  FileCheck2,
  BarChart3,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import type { AccountingPrintPayload, ShopSettings } from '../types/shop';

interface PrintableAccountingModalProps {
  payload: AccountingPrintPayload | null;
  shopSettings: ShopSettings;
  onClose: () => void;
}

type AccountingReportFormat =
  | 'executive_summary'
  | 'formal_ledger'
  | 'closing_slip_80mm';

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function formatDateTh(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const yearBe = Number(parts[0]) + 543;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthStr = THAI_MONTHS_SHORT[monthIdx] || parts[1];
  return `${day} ${monthStr} ${String(yearBe).slice(-2)}`;
}

function formatPaymentLabel(
  method: 'cash' | 'transfer' | 'other' | 'order_auto',
): string {
  switch (method) {
    case 'cash':
      return 'เงินสด';
    case 'transfer':
      return 'โอนเงิน';
    case 'other':
      return 'อื่นๆ';
    case 'order_auto':
      return 'ยอดขายออเดอร์';
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function createA4PageCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function renderA4AccountingCanvases(
  payload: AccountingPrintPayload,
  settings: ShopSettings,
  format: 'executive_summary' | 'formal_ledger',
): HTMLCanvasElement[] {
  const pages: HTMLCanvasElement[] = [];
  const width = 1240;
  const height = 1754;
  const padX = 76;
  const contentW = width - padX * 2;
  const bottomLimit = height - 96;

  let canvas = createA4PageCanvas();
  let ctx = canvas.getContext('2d')!;
  pages.push(canvas);

  let y = 78;

  const startNewPage = (repeatLedgerHeader = false) => {
    canvas = createA4PageCanvas();
    ctx = canvas.getContext('2d')!;
    pages.push(canvas);
    y = 74;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#52525b';
    ctx.font = '500 18px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(
      `${settings.shopName} · รายงานบัญชี (${payload.periodLabel})`,
      padX,
      y,
    );
    ctx.textAlign = 'right';
    ctx.fillText(`หน้า ${pages.length}`, width - padX, y);
    y += 18;
    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();
    y += 32;

    if (repeatLedgerHeader) {
      drawLedgerTableHeader();
    }
  };

  const drawLedgerTableHeader = () => {
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(padX, y, contentW, 44);
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(padX, y, contentW, 44);

    ctx.fillStyle = '#18181b';
    ctx.font = '700 18px "IBM Plex Sans Thai", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('วันที่', padX + 12, y + 29);
    ctx.fillText('หมวดหมู่', padX + 132, y + 29);
    ctx.fillText('รายการ', padX + 320, y + 29);
    ctx.textAlign = 'right';
    ctx.fillText('รายรับ (฿)', padX + 785, y + 29);
    ctx.fillText('รายจ่าย (฿)', padX + 935, y + 29);
    ctx.fillText('สะสม (฿)', padX + contentW - 12, y + 29);
    y += 44;
  };

  // Title Header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 32px "Prompt", "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(
    format === 'executive_summary'
      ? 'รายงานสรุปบัญชีรายรับ-รายจ่ายร้าน'
      : 'สมุดบัญชีรายรับ-รายจ่าย (ฉบับละเอียด)',
    padX,
    y,
  );
  y += 34;

  ctx.fillStyle = '#3f3f46';
  ctx.font = '500 20px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(
    `${settings.shopName} (${settings.ownersName}) · โทร. ${settings.phoneDisplay}`,
    padX,
    y,
  );
  y += 28;

  ctx.fillStyle = '#52525b';
  ctx.font = '400 18px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(
    `ช่วงเวลา: ${payload.periodLabel} · ${payload.orderScopeLabel}`,
    padX,
    y,
  );
  ctx.textAlign = 'right';
  ctx.fillText(
    `พิมพ์เมื่อ ${new Date().toLocaleDateString('th-TH')}`,
    width - padX,
    y,
  );
  y += 20;

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();
  y += 28;

  // 4 KPI Boxes
  const boxGap = 16;
  const boxW = (contentW - boxGap * 3) / 4;
  const boxH = 104;
  const kpis = [
    {
      label: 'รายรับรวม',
      val: `${payload.totalIncome.toLocaleString('th-TH')} ฿`,
      sub: `ออเดอร์ ${payload.orderIncome.toLocaleString('th-TH')} · อื่นๆ ${payload.manualIncome.toLocaleString('th-TH')}`,
      color: '#047857',
    },
    {
      label: 'รายจ่ายรวม',
      val: `${payload.totalExpense.toLocaleString('th-TH')} ฿`,
      sub: `${payload.expenseCount} รายการ`,
      color: '#be123c',
    },
    {
      label: 'กำไรสุทธิ',
      val: `${payload.netProfit >= 0 ? '+' : ''}${payload.netProfit.toLocaleString('th-TH')} ฿`,
      sub: `อัตรากำไร ${payload.profitMarginPct.toFixed(1)}%`,
      color: payload.netProfit >= 0 ? '#047857' : '#be123c',
    },
    {
      label: 'ออเดอร์ที่นับรายได้',
      val: `${payload.countedOrderCount} บิล`,
      sub: `เฉลี่ย ${payload.countedOrderCount > 0 ? Math.round(payload.orderIncome / payload.countedOrderCount).toLocaleString('th-TH') : 0} ฿/บิล`,
      color: '#18181b',
    },
  ];

  kpis.forEach((kpi, idx) => {
    const bx = padX + idx * (boxW + boxGap);
    ctx.fillStyle = '#fafafa';
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(bx, y, boxW, boxH);
    ctx.strokeRect(bx, y, boxW, boxH);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#52525b';
    ctx.font = '500 17px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(kpi.label, bx + 16, y + 30);

    ctx.fillStyle = kpi.color;
    ctx.font = '700 26px "Prompt", "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(kpi.val, bx + 16, y + 66);

    ctx.fillStyle = '#71717a';
    ctx.font = '400 15px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(truncateText(ctx, kpi.sub, boxW - 32), bx + 16, y + 90);
  });
  y += boxH + 30;

  // Executive Summary Extras: Category Breakdown & Daily Summary
  if (format === 'executive_summary') {
    const halfW = (contentW - 24) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#09090b';
    ctx.font = '700 21px "Prompt", "IBM Plex Sans Thai", sans-serif';
    ctx.fillText('สัดส่วนรายรับแยกตามหมวด', padX, y);
    ctx.fillText('สัดส่วนรายจ่ายแยกตามหมวด', padX + halfW + 24, y);
    y += 18;

    const maxCatRows = Math.max(
      payload.incomeCategories.slice(0, 5).length,
      payload.expenseCategories.slice(0, 5).length,
      1,
    );

    const drawCatSide = (
      items: AccountingPrintPayload['incomeCategories'],
      startX: number,
      barColor: string,
    ) => {
      let cy = y;
      if (items.length === 0) {
        ctx.fillStyle = '#71717a';
        ctx.font = '400 17px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('ไม่มีรายการในช่วงเวลานี้', startX, cy + 26);
        return;
      }
      items.slice(0, 5).forEach((cat) => {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#18181b';
        ctx.font = '500 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(
          truncateText(ctx, cat.category, halfW - 150),
          startX,
          cy + 20,
        );

        ctx.textAlign = 'right';
        ctx.fillStyle = '#3f3f46';
        ctx.font = '600 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(
          `${cat.amount.toLocaleString('th-TH')} ฿ (${cat.pct.toFixed(0)}%)`,
          startX + halfW,
          cy + 20,
        );

        ctx.fillStyle = '#f4f4f5';
        ctx.fillRect(startX, cy + 28, halfW, 8);
        ctx.fillStyle = barColor;
        ctx.fillRect(
          startX,
          cy + 28,
          Math.max(4, (halfW * Math.min(100, cat.pct)) / 100),
          8,
        );
        cy += 46;
      });
    };

    drawCatSide(payload.incomeCategories, padX, '#059669');
    drawCatSide(payload.expenseCategories, padX + halfW + 24, '#e11d48');
    y += maxCatRows * 46 + 26;

    // Daily breakdown table (up to 10 days on page 1)
    if (payload.dailySeries.length > 0) {
      if (y + 200 > bottomLimit) startNewPage(false);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#09090b';
      ctx.font = '700 21px "Prompt", "IBM Plex Sans Thai", sans-serif';
      ctx.fillText('สรุปยอดรายรับ-รายจ่ายรายวัน', padX, y);
      y += 16;

      ctx.fillStyle = '#f4f4f5';
      ctx.fillRect(padX, y, contentW, 40);
      ctx.strokeStyle = '#d4d4d8';
      ctx.strokeRect(padX, y, contentW, 40);
      ctx.fillStyle = '#18181b';
      ctx.font = '700 17px "IBM Plex Sans Thai", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('วันที่', padX + 16, y + 26);
      ctx.textAlign = 'right';
      ctx.fillText('รายรับรวม (฿)', padX + 520, y + 26);
      ctx.fillText('รายจ่ายรวม (฿)', padX + 800, y + 26);
      ctx.fillText('กำไร / ขาดทุนสุทธิ (฿)', padX + contentW - 16, y + 26);
      y += 40;

      for (const day of payload.dailySeries) {
        if (y + 42 > bottomLimit) {
          startNewPage(false);
        }
        ctx.strokeStyle = '#e4e4e7';
        ctx.strokeRect(padX, y, contentW, 38);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#18181b';
        ctx.font = '500 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(formatDateTh(day.dateKey), padX + 16, y + 25);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#047857';
        ctx.fillText(day.income.toLocaleString('th-TH'), padX + 520, y + 25);
        ctx.fillStyle = '#be123c';
        ctx.fillText(day.expense.toLocaleString('th-TH'), padX + 800, y + 25);
        ctx.fillStyle = day.net >= 0 ? '#047857' : '#be123c';
        ctx.font = '700 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(
          `${day.net >= 0 ? '+' : ''}${day.net.toLocaleString('th-TH')}`,
          padX + contentW - 16,
          y + 25,
        );
        y += 38;
      }
      y += 30;
    }
  }

  // Transaction Ledger Table
  if (y + 130 > bottomLimit) {
    startNewPage(false);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 21px "Prompt", "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(
    `รายการเดินบัญชีทั้งหมด (${payload.ledgerRows.length} รายการ)`,
    padX,
    y,
  );
  y += 16;

  drawLedgerTableHeader();

  if (payload.ledgerRows.length === 0) {
    ctx.strokeStyle = '#e4e4e7';
    ctx.strokeRect(padX, y, contentW, 56);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#71717a';
    ctx.font = '400 18px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText('ไม่พบรายการในช่วงเวลาที่เลือก', width / 2, y + 34);
    y += 56;
  } else {
    for (const row of payload.ledgerRows) {
      if (y + 44 > bottomLimit) {
        startNewPage(true);
      }
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, y, contentW, 42);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#27272a';
      ctx.font = '400 17px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText(formatDateTh(row.entryDate), padX + 12, y + 27);

      ctx.fillStyle = '#52525b';
      ctx.fillText(truncateText(ctx, row.category, 175), padX + 132, y + 27);

      ctx.fillStyle = '#09090b';
      ctx.font = '500 17px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText(truncateText(ctx, row.title, 330), padX + 320, y + 27);

      ctx.textAlign = 'right';
      if (row.type === 'income') {
        ctx.fillStyle = '#047857';
        ctx.font = '700 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(
          `+${row.amount.toLocaleString('th-TH')}`,
          padX + 785,
          y + 27,
        );
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '400 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText('-', padX + 935, y + 27);
      } else {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '400 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText('-', padX + 785, y + 27);
        ctx.fillStyle = '#be123c';
        ctx.font = '700 17px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(
          `-${row.amount.toLocaleString('th-TH')}`,
          padX + 935,
          y + 27,
        );
      }

      ctx.fillStyle = row.runningBalance >= 0 ? '#18181b' : '#be123c';
      ctx.font = '600 17px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText(
        row.runningBalance.toLocaleString('th-TH'),
        padX + contentW - 12,
        y + 27,
      );

      y += 42;
    }
  }

  // Footer Totals & Signature
  if (y + 150 > bottomLimit) {
    startNewPage(false);
  }
  ctx.fillStyle = '#fafafa';
  ctx.fillRect(padX, y, contentW, 48);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, y, contentW, 48);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 19px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('รวมยอดสุทธิในช่วงเวลานี้', padX + 16, y + 31);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#047857';
  ctx.fillText(
    `+${payload.totalIncome.toLocaleString('th-TH')}`,
    padX + 785,
    y + 31,
  );
  ctx.fillStyle = '#be123c';
  ctx.fillText(
    `-${payload.totalExpense.toLocaleString('th-TH')}`,
    padX + 935,
    y + 31,
  );
  ctx.fillStyle = payload.netProfit >= 0 ? '#047857' : '#be123c';
  ctx.fillText(
    `${payload.netProfit >= 0 ? '+' : ''}${payload.netProfit.toLocaleString('th-TH')} ฿`,
    padX + contentW - 12,
    y + 31,
  );
  y += 86;

  if (format === 'formal_ledger') {
    ctx.strokeStyle = '#71717a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX + 60, y + 28);
    ctx.lineTo(padX + 380, y + 28);
    ctx.moveTo(width - padX - 380, y + 28);
    ctx.lineTo(width - padX - 60, y + 28);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#3f3f46';
    ctx.font = '400 17px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText('ผู้จัดทำบัญชี / ผู้บันทึกรายการ', padX + 220, y + 54);
    ctx.fillText(
      `เจ้าของร้าน (${settings.ownersName})`,
      width - padX - 220,
      y + 54,
    );
  }

  return pages;
}

function renderClosingSlipCanvas(
  payload: AccountingPrintPayload,
  settings: ShopSettings,
): HTMLCanvasElement {
  const width = 720;
  const padX = 44;
  const maxCats = Math.max(payload.expenseCategories.length, 1);
  const maxDays = Math.min(payload.dailySeries.length, 14);
  const estimatedHeight = 760 + maxCats * 38 + maxDays * 34;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = estimatedHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, estimatedHeight);

  const drawDashed = (yPos: number) => {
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

  const drawPair = (
    yPos: number,
    left: string,
    right: string,
    color = '#09090b',
    bold = false,
  ) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#3f3f46';
    ctx.font = '400 20px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(truncateText(ctx, left, 380), padX, yPos);
    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.font = `${bold ? '700' : '600'} 21px "IBM Plex Sans Thai", sans-serif`;
    ctx.fillText(right, width - padX, yPos);
    return yPos + 34;
  };

  let y = 56;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 28px "Prompt", "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('ใบสรุปปิดยอดบัญชีร้าน', width / 2, y);
  y += 34;

  ctx.fillStyle = '#3f3f46';
  ctx.font = '500 21px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(settings.shopName, width / 2, y);
  y += 28;
  ctx.font = '400 18px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(`ช่วงเวลา: ${payload.periodLabel}`, width / 2, y);
  y += 26;

  drawDashed(y);
  y += 36;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 22px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('สรุปรายรับ', padX, y);
  y += 34;

  y = drawPair(
    y,
    `ยอดขายจากออเดอร์ (${payload.countedOrderCount} บิล)`,
    `${payload.orderIncome.toLocaleString('th-TH')} บาท`,
    '#047857',
  );
  y = drawPair(
    y,
    'รายรับเพิ่มเติม / หน้าร้าน',
    `${payload.manualIncome.toLocaleString('th-TH')} บาท`,
    '#047857',
  );
  y = drawPair(
    y,
    'รวมรายรับทั้งหมด',
    `+${payload.totalIncome.toLocaleString('th-TH')} บาท`,
    '#047857',
    true,
  );

  y += 4;
  drawDashed(y);
  y += 36;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 22px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('สรุปรายจ่ายแยกหมวด', padX, y);
  y += 34;

  if (payload.expenseCategories.length === 0) {
    ctx.fillStyle = '#71717a';
    ctx.font = '400 19px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText('ไม่มีรายจ่ายในช่วงเวลานี้', padX, y);
    y += 32;
  } else {
    for (const cat of payload.expenseCategories) {
      y = drawPair(
        y,
        `${cat.category} (${cat.count})`,
        `-${cat.amount.toLocaleString('th-TH')} บาท`,
        '#be123c',
      );
    }
  }
  y = drawPair(
    y,
    'รวมรายจ่ายทั้งหมด',
    `-${payload.totalExpense.toLocaleString('th-TH')} บาท`,
    '#be123c',
    true,
  );

  y += 6;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();
  y += 40;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 26px "Prompt", "IBM Plex Sans Thai", sans-serif';
  ctx.fillText('กำไรสุทธิ', padX, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = payload.netProfit >= 0 ? '#047857' : '#be123c';
  ctx.fillText(
    `${payload.netProfit >= 0 ? '+' : ''}${payload.netProfit.toLocaleString('th-TH')} บาท`,
    width - padX,
    y,
  );
  y += 30;

  ctx.textAlign = 'right';
  ctx.fillStyle = '#52525b';
  ctx.font = '400 18px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(`อัตรากำไร ${payload.profitMarginPct.toFixed(1)}%`, width - padX, y);
  y += 28;

  drawDashed(y);
  y += 34;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#52525b';
  ctx.font = '400 18px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(
    `บันทึกเมื่อ ${new Date().toLocaleString('th-TH')} · ${settings.ownersName}`,
    width / 2,
    y,
  );

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = width;
  finalCanvas.height = y + 36;
  const fCtx = finalCanvas.getContext('2d')!;
  fCtx.fillStyle = '#ffffff';
  fCtx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
  fCtx.drawImage(canvas, 0, 0);
  return finalCanvas;
}

export function PrintableAccountingModal({
  payload,
  shopSettings,
  onClose,
}: PrintableAccountingModalProps) {
  const [reportFormat, setReportFormat] =
    useState<AccountingReportFormat>('executive_summary');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  if (!payload) return null;

  const buildCanvases = async (): Promise<HTMLCanvasElement[]> => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    if (reportFormat === 'closing_slip_80mm') {
      return [renderClosingSlipCanvas(payload, shopSettings)];
    }
    return renderA4AccountingCanvases(payload, shopSettings, reportFormat);
  };

  const handleDownloadPdf = async () => {
    try {
      const canvases = await buildCanvases();
      if (reportFormat === 'closing_slip_80mm') {
        const c = canvases[0];
        const widthMm = 80;
        const heightMm = Math.max(95, (c.height / c.width) * widthMm);
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: [widthMm, heightMm],
        });
        pdf.addImage(
          c.toDataURL('image/jpeg', 0.96),
          'JPEG',
          0,
          0,
          widthMm,
          heightMm,
        );
        pdf.save(`accounting-closing-slip.pdf`);
      } else {
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
        });
        canvases.forEach((c, idx) => {
          if (idx > 0) pdf.addPage('a4', 'portrait');
          pdf.addImage(c.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 210, 297);
        });
        pdf.save(
          reportFormat === 'executive_summary'
            ? 'accounting-summary-A4.pdf'
            : 'accounting-ledger-A4.pdf',
        );
      }
      setExportMessage('ดาวน์โหลดรายงานบัญชี (.PDF) เรียบร้อยแล้ว');
    } catch {
      setExportMessage('ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleDownloadPng = async () => {
    try {
      const canvases = await buildCanvases();
      let output: HTMLCanvasElement;
      if (canvases.length === 1) {
        output = canvases[0];
      } else {
        const gap = 24;
        const totalHeight =
          canvases.reduce((s, c) => s + c.height, 0) +
          gap * (canvases.length - 1);
        output = document.createElement('canvas');
        output.width = canvases[0].width;
        output.height = totalHeight;
        const ctx = output.getContext('2d')!;
        ctx.fillStyle = '#e4e4e7';
        ctx.fillRect(0, 0, output.width, output.height);
        let offsetY = 0;
        for (const c of canvases) {
          ctx.drawImage(c, 0, offsetY);
          offsetY += c.height + gap;
        }
      }
      const link = document.createElement('a');
      link.href = output.toDataURL('image/png');
      link.download = `accounting-${reportFormat}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setExportMessage('บันทึกรูปรายงานบัญชี (.PNG) เรียบร้อยแล้ว');
    } catch {
      setExportMessage('ไม่สามารถสร้างไฟล์รูปภาพได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleDownloadCsv = () => {
    const header = [
      'ลำดับ',
      'วันที่',
      'ประเภท',
      'หมวดหมู่',
      'รายการ',
      'ช่องทาง',
      'รายรับ (บาท)',
      'รายจ่าย (บาท)',
      'คงเหลือสะสม (บาท)',
      'หมายเหตุ',
    ];
    const rows = payload.ledgerRows.map((row, index) => [
      index + 1,
      row.entryDate,
      row.type === 'income' ? 'รายรับ' : 'รายจ่าย',
      row.category,
      row.title,
      formatPaymentLabel(row.paymentMethod),
      row.type === 'income' ? row.amount : 0,
      row.type === 'expense' ? row.amount : 0,
      row.runningBalance,
      row.note,
    ]);
    const summaryFooter = [
      [''],
      ['สรุปช่วงเวลา', payload.periodLabel],
      ['รายรับรวม (บาท)', payload.totalIncome],
      ['รายจ่ายรวม (บาท)', payload.totalExpense],
      ['กำไรสุทธิ (บาท)', payload.netProfit],
    ];
    const csvLines = [header, ...rows, ...summaryFooter]
      .map((cols) => cols.map(escapeCsvCell).join(','))
      .join('\r\n');

    const blob = new Blob([`\uFEFF${csvLines}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `accounting-ledger.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExportMessage(
      'ดาวน์โหลดไฟล์ Excel (.CSV) เรียบร้อยแล้ว — เปิดด้วย Excel หรือ Google Sheets ได้ทันที',
    );
  };

  const handleDownloadHtml = () => {
    const rowsHtml = payload.ledgerRows
      .map(
        (r, i) => `
      <tr>
        <td class="num">${i + 1}</td>
        <td>${escapeHtml(formatDateTh(r.entryDate))}</td>
        <td>${escapeHtml(r.category)}</td>
        <td>${escapeHtml(r.title)}</td>
        <td class="num inc">${r.type === 'income' ? `+${r.amount.toLocaleString('th-TH')}` : '-'}</td>
        <td class="num exp">${r.type === 'expense' ? `-${r.amount.toLocaleString('th-TH')}` : '-'}</td>
        <td class="num bold">${r.runningBalance.toLocaleString('th-TH')}</td>
      </tr>`,
      )
      .join('');

    const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>รายงานบัญชีรายรับ-รายจ่าย - ${escapeHtml(shopSettings.shopName)}</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: "IBM Plex Sans Thai", sans-serif; color: #111; margin: 0; padding: 20px; background: #fff; }
    .wrap { max-width: ${reportFormat === 'closing_slip_80mm' ? '80mm' : '190mm'}; margin: 0 auto; }
    h1 { font-size: 20px; margin: 0 0 4px 0; }
    p { margin: 2px 0; font-size: 12px; color: #444; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0; }
    .kpi { border: 1px solid #d4d4d8; padding: 10px; border-radius: 6px; }
    .kpi .l { font-size: 11px; color: #555; }
    .kpi .v { font-size: 16px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
    th, td { border: 1px solid #d4d4d8; padding: 6px 8px; text-align: left; }
    th { background: #f4f4f5; font-weight: 700; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .inc { color: #047857; font-weight: 600; }
    .exp { color: #be123c; font-weight: 600; }
    .bold { font-weight: 700; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="no-print" style="margin-bottom:12px;text-align:right;">
      <button onclick="window.print()" style="padding:8px 16px;cursor:pointer;">สั่งพิมพ์รายงานนี้</button>
    </div>
    <h1>รายงานบัญชีรายรับ-รายจ่าย · ${escapeHtml(shopSettings.shopName)}</h1>
    <p>${escapeHtml(shopSettings.ownersName)} · โทร. ${escapeHtml(shopSettings.phoneDisplay)} · ช่วงเวลา: ${escapeHtml(payload.periodLabel)}</p>
    <div class="kpis">
      <div class="kpi"><div class="l">รายรับรวม</div><div class="v inc">+${payload.totalIncome.toLocaleString('th-TH')} ฿</div></div>
      <div class="kpi"><div class="l">รายจ่ายรวม</div><div class="v exp">-${payload.totalExpense.toLocaleString('th-TH')} ฿</div></div>
      <div class="kpi"><div class="l">กำไรสุทธิ</div><div class="v">${payload.netProfit >= 0 ? '+' : ''}${payload.netProfit.toLocaleString('th-TH')} ฿</div></div>
      <div class="kpi"><div class="l">ออเดอร์ที่นับรายได้</div><div class="v">${payload.countedOrderCount} บิล</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th class="num">#</th>
          <th>วันที่</th>
          <th>หมวดหมู่</th>
          <th>รายการ</th>
          <th class="num">รายรับ (฿)</th>
          <th class="num">รายจ่าย (฿)</th>
          <th class="num">สะสม (฿)</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>
  <script>window.addEventListener('load', () => { setTimeout(() => window.print(), 300); });</script>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `accounting-${reportFormat}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExportMessage('ดาวน์โหลดไฟล์พร้อมพิมพ์ (.HTML) เรียบร้อยแล้ว');
  };

  const handleBrowserPrint = () => {
    const isInIframe = window.self !== window.top;
    try {
      window.print();
      if (isInIframe) {
        setExportMessage(
          'หากหน้าต่างพิมพ์ไม่เปิดในพรีวิว กรุณาใช้ปุ่ม ".PDF", ".PNG", ".CSV (Excel)" หรือ ".HTML" ด้านบนครับ',
        );
      }
    } catch {
      setExportMessage(
        'เบราว์เซอร์บล็อกการสั่งพิมพ์โดยตรง กรุณาใช้ปุ่ม ".PDF" หรือ ".HTML" แทนครับ',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-zinc-950/60 backdrop-blur-[2px] flex flex-col print:static print:inset-auto print:bg-white"
      role="dialog"
      aria-modal="true"
      aria-label="พิมพ์และส่งออกรายงานบัญชีร้าน"
    >
      {/* Toolbar */}
      <div className="bg-white border-b border-zinc-200 px-4 sm:px-6 py-3 space-y-2.5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900">
              พิมพ์ / ส่งออกรายงานบัญชีหลายรูปแบบ
            </h2>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
              <button
                type="button"
                onClick={() => setReportFormat('executive_summary')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  reportFormat === 'executive_summary'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>สรุปผู้บริหาร (A4)</span>
              </button>
              <button
                type="button"
                onClick={() => setReportFormat('formal_ledger')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  reportFormat === 'formal_ledger'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>สมุดบัญชีละเอียด (A4)</span>
              </button>
              <button
                type="button"
                onClick={() => setReportFormat('closing_slip_80mm')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  reportFormat === 'closing_slip_80mm'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>สลิปปิดยอด 80 มม.</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer whitespace-nowrap"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>ส่งออก .PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel (.CSV)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>รูปภาพ .PNG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-amber-700" />
              <span>ไฟล์ .HTML</span>
            </button>
            <button
              type="button"
              onClick={handleBrowserPrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>สั่งพิมพ์</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างพิมพ์รายงานบัญชี"
              className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {exportMessage && (
          <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            {exportMessage}
          </p>
        )}
      </div>

      {/* Live Preview */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 print:overflow-visible print:p-0">
        {reportFormat === 'closing_slip_80mm' ? (
          <article className="mx-auto max-w-[360px] bg-white border border-zinc-300 rounded-xl p-5 text-zinc-950 space-y-4 print:border-zinc-800 print:rounded-none">
            <div className="text-center pb-3 border-b border-dashed border-zinc-400 space-y-1">
              <p className="font-display text-base font-bold">
                ใบสรุปปิดยอดบัญชีร้าน
              </p>
              <p className="text-xs font-medium text-zinc-700">
                {shopSettings.shopName}
              </p>
              <p className="text-[11px] text-zinc-500">
                ช่วงเวลา: {payload.periodLabel}
              </p>
            </div>

            <div className="pb-3 border-b border-dashed border-zinc-400 space-y-1.5 text-xs">
              <p className="font-bold text-zinc-900">สรุปรายรับ</p>
              <div className="flex justify-between">
                <span className="text-zinc-600">
                  ยอดขายออเดอร์ ({payload.countedOrderCount} บิล)
                </span>
                <span className="font-semibold tabular-nums text-emerald-700">
                  {payload.orderIncome.toLocaleString('th-TH')} บาท
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">รายรับเพิ่มเติม</span>
                <span className="font-semibold tabular-nums text-emerald-700">
                  {payload.manualIncome.toLocaleString('th-TH')} บาท
                </span>
              </div>
              <div className="flex justify-between font-bold pt-1">
                <span>รวมรายรับทั้งหมด</span>
                <span className="tabular-nums text-emerald-700">
                  +{payload.totalIncome.toLocaleString('th-TH')} บาท
                </span>
              </div>
            </div>

            <div className="pb-3 border-b border-dashed border-zinc-400 space-y-1.5 text-xs">
              <p className="font-bold text-zinc-900">สรุปรายจ่ายแยกหมวด</p>
              {payload.expenseCategories.length === 0 ? (
                <p className="text-zinc-500">ไม่มีรายจ่ายในช่วงเวลานี้</p>
              ) : (
                payload.expenseCategories.map((cat) => (
                  <div key={cat.category} className="flex justify-between gap-2">
                    <span className="text-zinc-600">
                      {cat.category} ({cat.count})
                    </span>
                    <span className="font-semibold tabular-nums text-rose-700 shrink-0">
                      -{cat.amount.toLocaleString('th-TH')} บาท
                    </span>
                  </div>
                ))
              )}
              <div className="flex justify-between font-bold pt-1">
                <span>รวมรายจ่ายทั้งหมด</span>
                <span className="tabular-nums text-rose-700">
                  -{payload.totalExpense.toLocaleString('th-TH')} บาท
                </span>
              </div>
            </div>

            <div className="pt-1 space-y-1">
              <div className="flex justify-between items-baseline text-sm font-bold">
                <span>กำไรสุทธิ</span>
                <span
                  className={`text-base tabular-nums ${
                    payload.netProfit >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {payload.netProfit >= 0 ? '+' : ''}
                  {payload.netProfit.toLocaleString('th-TH')} บาท
                </span>
              </div>
              <p className="text-right text-[11px] text-zinc-500 tabular-nums">
                อัตรากำไรสุทธิ {payload.profitMarginPct.toFixed(1)}%
              </p>
            </div>
          </article>
        ) : (
          <article className="mx-auto max-w-[920px] bg-white border border-zinc-300 rounded-xl p-6 sm:p-8 text-zinc-950 space-y-6 print:border-none print:p-0">
            <div className="pb-4 border-b-2 border-zinc-900 flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-xl font-bold text-zinc-950">
                  {reportFormat === 'executive_summary'
                    ? 'รายงานสรุปบัญชีรายรับ-รายจ่ายร้าน'
                    : 'สมุดบัญชีรายรับ-รายจ่าย (ฉบับละเอียด)'}
                </h3>
                <p className="text-sm text-zinc-700">
                  {shopSettings.shopName} ({shopSettings.ownersName}) · โทร.{' '}
                  {shopSettings.phoneDisplay}
                </p>
                <p className="text-xs text-zinc-500">
                  ช่วงเวลา: {payload.periodLabel} · {payload.orderScopeLabel}
                </p>
              </div>
              <p className="text-xs text-zinc-500 tabular-nums">
                พิมพ์เมื่อ {new Date().toLocaleDateString('th-TH')}
              </p>
            </div>

            {/* 4 KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-lg border border-zinc-200 bg-neutral-50">
                <p className="text-xs text-zinc-500">รายรับรวม</p>
                <p className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                  +{payload.totalIncome.toLocaleString('th-TH')} ฿
                </p>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  ออเดอร์ {payload.orderIncome.toLocaleString('th-TH')} · อื่นๆ{' '}
                  {payload.manualIncome.toLocaleString('th-TH')}
                </p>
              </div>
              <div className="p-3.5 rounded-lg border border-zinc-200 bg-neutral-50">
                <p className="text-xs text-zinc-500">รายจ่ายรวม</p>
                <p className="text-lg font-bold text-rose-700 tabular-nums mt-0.5">
                  -{payload.totalExpense.toLocaleString('th-TH')} ฿
                </p>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  {payload.expenseCount} รายการ
                </p>
              </div>
              <div className="p-3.5 rounded-lg border border-zinc-200 bg-neutral-50">
                <p className="text-xs text-zinc-500">กำไรสุทธิ</p>
                <p
                  className={`text-lg font-bold tabular-nums mt-0.5 ${
                    payload.netProfit >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {payload.netProfit >= 0 ? '+' : ''}
                  {payload.netProfit.toLocaleString('th-TH')} ฿
                </p>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  อัตรากำไร {payload.profitMarginPct.toFixed(1)}%
                </p>
              </div>
              <div className="p-3.5 rounded-lg border border-zinc-200 bg-neutral-50">
                <p className="text-xs text-zinc-500">ออเดอร์ที่นับรายได้</p>
                <p className="text-lg font-bold text-zinc-900 tabular-nums mt-0.5">
                  {payload.countedOrderCount} บิล
                </p>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  เฉลี่ย{' '}
                  {payload.countedOrderCount > 0
                    ? Math.round(
                        payload.orderIncome / payload.countedOrderCount,
                      ).toLocaleString('th-TH')
                    : 0}{' '}
                  ฿/บิล
                </p>
              </div>
            </div>

            {reportFormat === 'executive_summary' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold text-zinc-900">
                    สัดส่วนรายรับตามหมวดหมู่
                  </h4>
                  {payload.incomeCategories.length === 0 ? (
                    <p className="text-xs text-zinc-500">ไม่มีรายรับ</p>
                  ) : (
                    payload.incomeCategories.map((c) => (
                      <div key={c.category} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-zinc-700">{c.category}</span>
                          <span className="font-semibold tabular-nums text-emerald-700">
                            {c.amount.toLocaleString('th-TH')} ฿ ({c.pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600"
                            style={{ width: `${Math.min(100, c.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold text-zinc-900">
                    สัดส่วนรายจ่ายตามหมวดหมู่
                  </h4>
                  {payload.expenseCategories.length === 0 ? (
                    <p className="text-xs text-zinc-500">ไม่มีรายจ่าย</p>
                  ) : (
                    payload.expenseCategories.map((c) => (
                      <div key={c.category} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-zinc-700">{c.category}</span>
                          <span className="font-semibold tabular-nums text-rose-700">
                            {c.amount.toLocaleString('th-TH')} ฿ ({c.pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-rose-600"
                            style={{ width: `${Math.min(100, c.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Ledger Table */}
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-zinc-900">
                ตารางเดินบัญชี ({payload.ledgerRows.length} รายการ)
              </h4>
              <div className="overflow-x-auto border border-zinc-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-zinc-100 text-zinc-700">
                    <tr>
                      <th className="py-2.5 px-3 text-left font-semibold">
                        วันที่
                      </th>
                      <th className="py-2.5 px-3 text-left font-semibold">
                        หมวดหมู่
                      </th>
                      <th className="py-2.5 px-3 text-left font-semibold">
                        รายการ
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold">
                        รายรับ (฿)
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold">
                        รายจ่าย (฿)
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold">
                        สะสม (฿)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {payload.ledgerRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-6 text-center text-zinc-500"
                        >
                          ไม่พบรายการในช่วงเวลาที่เลือก
                        </td>
                      </tr>
                    ) : (
                      payload.ledgerRows.map((row) => (
                        <tr key={row.rowKey}>
                          <td className="py-2 px-3 whitespace-nowrap text-zinc-700 tabular-nums">
                            {formatDateTh(row.entryDate)}
                          </td>
                          <td className="py-2 px-3 text-zinc-600">
                            {row.category}
                          </td>
                          <td className="py-2 px-3 font-medium text-zinc-900">
                            {row.title}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                            {row.type === 'income'
                              ? `+${row.amount.toLocaleString('th-TH')}`
                              : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-rose-700 tabular-nums">
                            {row.type === 'expense'
                              ? `-${row.amount.toLocaleString('th-TH')}`
                              : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-zinc-900 tabular-nums">
                            {row.runningBalance.toLocaleString('th-TH')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot className="bg-neutral-50 border-t-2 border-zinc-900 font-bold">
                    <tr>
                      <td colSpan={3} className="py-2.5 px-3 text-zinc-900">
                        รวมสุทธิในช่วงเวลานี้
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 tabular-nums">
                        +{payload.totalIncome.toLocaleString('th-TH')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-rose-700 tabular-nums">
                        -{payload.totalExpense.toLocaleString('th-TH')}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right tabular-nums ${
                          payload.netProfit >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {payload.netProfit >= 0 ? '+' : ''}
                        {payload.netProfit.toLocaleString('th-TH')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {reportFormat === 'formal_ledger' && (
              <div className="pt-8 grid grid-cols-2 gap-8 text-center text-xs text-zinc-600">
                <div className="space-y-2">
                  <div className="border-b border-zinc-400 w-48 mx-auto h-8" />
                  <p>ผู้จัดทำบัญชี / ผู้บันทึกรายการ</p>
                </div>
                <div className="space-y-2">
                  <div className="border-b border-zinc-400 w-48 mx-auto h-8" />
                  <p>เจ้าของร้าน ({shopSettings.ownersName})</p>
                </div>
              </div>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
