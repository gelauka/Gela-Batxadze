import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import PDFDocument from 'pdfkit';

const fontsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/fonts');
const REGULAR = path.join(fontsDir, 'NotoSansGeorgian-Regular.ttf');
const BOLD = path.join(fontsDir, 'NotoSansGeorgian-Bold.ttf');

const LABELS = {
  ka: {
    sku: 'კოდი',
    name: 'დასახელება',
    category: 'კატეგორია',
    warehouse: 'საწყობი',
    quantity: 'რაოდენობა',
    unit: 'ერთეული',
    cost: 'თვითღირებულება',
    value: 'ღირებულება',
    min_stock: 'მინიმუმი',
    deficit: 'დეფიციტი',
    created_at: 'თარიღი',
    type: 'ტიპი',
    user_name: 'მომხმარებელი',
    reference: 'დოკუმენტი',
    note: 'შენიშვნა',
    number: 'ნომერი',
    supplier: 'მომწოდებელი',
    status: 'სტატუსი',
    items: 'პოზიციები',
    total: 'ჯამი',
    report_stock: 'მარაგების ანგარიში',
    report_low_stock: 'მინიმალური მარაგის ანგარიში',
    report_movements: 'მოძრაობების ანგარიში',
    report_purchases: 'შესყიდვების ანგარიში',
    generated: 'გენერირებულია',
    by: 'მომხმარებელი',
    total_row: 'სულ',
    page: 'გვ.',
    types: { in: 'მიღება', out: 'გაცემა', adjust: 'კორექტირება', transfer_in: 'ტრანსფერი (შემოსვლა)', transfer_out: 'ტრანსფერი (გასვლა)' },
    statuses: { draft: 'დრაფტი', ordered: 'შეკვეთილი', received: 'მიღებული', cancelled: 'გაუქმებული' },
    units: { pcs: 'ცალი', kg: 'კგ', g: 'გრ', l: 'ლ', box: 'ყუთი', pack: 'შეკვრა' },
  },
  en: {
    sku: 'SKU',
    name: 'Name',
    category: 'Category',
    warehouse: 'Warehouse',
    quantity: 'Quantity',
    unit: 'Unit',
    cost: 'Cost',
    value: 'Value',
    min_stock: 'Minimum',
    deficit: 'Deficit',
    created_at: 'Date',
    type: 'Type',
    user_name: 'User',
    reference: 'Reference',
    note: 'Note',
    number: 'Number',
    supplier: 'Supplier',
    status: 'Status',
    items: 'Items',
    total: 'Total',
    report_stock: 'Stock report',
    report_low_stock: 'Low stock report',
    report_movements: 'Movements report',
    report_purchases: 'Purchases report',
    generated: 'Generated',
    by: 'By',
    total_row: 'Total',
    page: 'Page',
    types: { in: 'Receipt', out: 'Issue', adjust: 'Adjustment', transfer_in: 'Transfer in', transfer_out: 'Transfer out' },
    statuses: { draft: 'Draft', ordered: 'Ordered', received: 'Received', cancelled: 'Cancelled' },
    units: { pcs: 'pcs', kg: 'kg', g: 'g', l: 'l', box: 'box', pack: 'pack' },
  },
};

export function labels(lang) {
  return LABELS[lang === 'en' ? 'en' : 'ka'];
}

/** Build a single-sheet .xlsx buffer with a header row. */
export function buildXlsx({ sheetName, columns, rows, totals = null }) {
  const header = columns.map((c) => c.label);
  const body = rows.map((row) => columns.map((c) => row[c.key] ?? ''));
  const matrix = [header, ...body];
  if (totals) matrix.push(columns.map((c, index) => (index === 0 ? totals.label : totals[c.key] ?? '')));
  const sheet = XLSX.utils.aoa_to_sheet(matrix);
  sheet['!cols'] = columns.map((c) => ({ wch: c.width || Math.max(12, String(c.label).length + 4) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName.slice(0, 31));
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

function fitText(doc, text, width, size) {
  doc.fontSize(size);
  let value = String(text ?? '');
  if (doc.widthOfString(value) <= width) return value;
  while (value.length > 1 && doc.widthOfString(`${value}…`) > width) {
    value = value.slice(0, -1);
  }
  return `${value}…`;
}

/** Stream a formatted PDF table straight to the HTTP response. */
export function streamPdf(res, { filename, title, subtitle, columns, rows, totals, meta = [] }) {
  const landscape = columns.length > 6;
  const doc = new PDFDocument({
    size: 'A4',
    layout: landscape ? 'landscape' : 'portrait',
    margin: 36,
    bufferPages: true,
    info: { Title: title },
  });

  try {
    doc.registerFont('geo', REGULAR);
    doc.registerFont('geo-bold', BOLD);
    doc.font('geo');
  } catch {
    /* fall back to a built-in font if the font files are missing */
  }
  const bold = () => {
    try {
      doc.font('geo-bold');
    } catch {
      doc.font('Helvetica-Bold');
    }
  };
  const regular = () => {
    try {
      doc.font('geo');
    } catch {
      doc.font('Helvetica');
    }
  };

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  const left = doc.page.margins.left;
  const usable = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const weights = columns.map((c) => c.weight || 1);
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / weightSum) * usable);
  const rowHeight = 20;
  const bottomLimit = () => doc.page.height - doc.page.margins.bottom - 26;
  let pageNo = 1;

  const drawFooter = () => {
    const y = doc.page.height - doc.page.margins.bottom + 6;
    regular();
    doc.fontSize(8).fillColor('#7c8698');
    doc.text(`${pageNo}`, left, y, { width: usable, align: 'right' });
    doc.fillColor('#0f172a');
  };

  const drawHeader = () => {
    bold();
    doc.fontSize(16).fillColor('#0f172a');
    doc.text(title, left, doc.page.margins.top, { width: usable });
    regular();
    doc.fontSize(9).fillColor('#5b6577');
    if (subtitle) doc.text(subtitle, { width: usable });
    if (meta.length) doc.text(meta.join('   ·   '), { width: usable });
    doc.fillColor('#0f172a');
    doc.moveDown(0.8);
  };

  const drawTableHead = () => {
    const y = doc.y;
    doc.save();
    doc.rect(left, y, usable, rowHeight).fill('#f1f3f9');
    doc.restore();
    bold();
    doc.fontSize(8.5).fillColor('#334155');
    let x = left;
    columns.forEach((column, index) => {
      doc.text(fitText(doc, column.label, widths[index] - 10, 8.5), x + 5, y + 6, {
        width: widths[index] - 10,
        align: column.align || 'left',
        lineBreak: false,
      });
      x += widths[index];
    });
    doc.fillColor('#0f172a');
    doc.y = y + rowHeight;
    regular();
  };

  drawHeader();
  drawTableHead();

  for (const row of rows) {
    if (doc.y + rowHeight > bottomLimit()) {
      drawFooter();
      doc.addPage();
      pageNo += 1;
      drawHeader();
      drawTableHead();
    }
    const y = doc.y;
    if (pageNo % 2 === 0) {
      doc.save();
      doc.rect(left, y, usable, rowHeight).fill('#fafbfe');
      doc.restore();
    }
    doc.fontSize(8.5).fillColor('#1f2937');
    let x = left;
    columns.forEach((column, index) => {
      doc.text(fitText(doc, row[column.key], widths[index] - 10, 8.5), x + 5, y + 6, {
        width: widths[index] - 10,
        align: column.align || 'left',
        lineBreak: false,
      });
      x += widths[index];
    });
    doc.y = y + rowHeight;
    doc.moveTo(left, doc.y).lineTo(left + usable, doc.y).lineWidth(0.4).strokeColor('#eceff6').stroke();
  }

  if (totals) {
    if (doc.y + rowHeight > bottomLimit()) {
      drawFooter();
      doc.addPage();
      pageNo += 1;
      drawHeader();
      drawTableHead();
    }
    const y = doc.y;
    doc.save();
    doc.rect(left, y, usable, rowHeight).fill('#eef0fb');
    doc.restore();
    bold();
    doc.fontSize(9).fillColor('#1e1b4b');
    let x = left;
    columns.forEach((column, index) => {
      const value = index === 0 ? totals.label : totals[column.key] ?? '';
      doc.text(fitText(doc, value, widths[index] - 10, 9), x + 5, y + 6, {
        width: widths[index] - 10,
        align: column.align || 'left',
        lineBreak: false,
      });
      x += widths[index];
    });
    doc.fillColor('#0f172a');
    doc.y = y + rowHeight;
  }

  drawFooter();
  doc.end();
}

export function formatMoney(value, lang) {
  const n = Number(value || 0);
  return `${n.toLocaleString(lang === 'en' ? 'en-US' : 'ka-GE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ₾`;
}
