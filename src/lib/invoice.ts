import { jsPDF } from 'jspdf';
import type { Order, StoreSettings } from '../types';
import { ORDER_STATUS_LABELS } from '../types';
import { formatDate } from './format';

function pdfMoney(value: number): string {
  return `INR ${Math.round(value).toLocaleString('en-IN')}`;
}

export function downloadInvoicePdf(order: Order, settings: StoreSettings): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  let y = 54;

  // Brand header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.storeName || 'OSMSKART', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  y += 16;
  doc.text(settings.businessAddress, margin, y, { maxWidth: 280 });
  y += 24;
  doc.text(`GSTIN: ${settings.gstNumber}  |  ${settings.supportEmail}  |  ${settings.supportPhone}`, margin, y);

  // Invoice meta on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(29, 78, 216);
  doc.text('TAX INVOICE', pageWidth - margin, 54, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Order #: ${order.orderNumber}`, pageWidth - margin, 72, { align: 'right' });
  doc.text(`Date: ${formatDate(order.createdAt)}`, pageWidth - margin, 86, { align: 'right' });
  doc.text(`Status: ${ORDER_STATUS_LABELS[order.status]}`, pageWidth - margin, 100, { align: 'right' });
  doc.text(`Payment: ${order.paymentMethod} (${order.paymentStatus})`, pageWidth - margin, 114, { align: 'right' });

  y += 22;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Billing & Shipping Block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('SHIP TO', margin, y);
  doc.text('TRACKING & DELIVERY', pageWidth / 2 + 20, y);

  y += 15;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(order.shippingAddress.fullName || order.customerName, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Carrier: ${order.carrier || 'OSMSKART Express'}\nTracking: ${order.trackingNumber || 'Pending dispatch'}\nEst. Delivery: ${formatDate(order.estimatedDelivery)}`,
    pageWidth / 2 + 20,
    y
  );

  y += 14;
  const addrLines = [
    order.shippingAddress.line1,
    order.shippingAddress.line2,
    `${order.shippingAddress.city}${order.shippingAddress.district ? `, ${order.shippingAddress.district}` : ''}`,
    `${order.shippingAddress.state} - ${order.shippingAddress.pincode}`,
    `Phone: ${order.customerPhone} | Email: ${order.customerEmail}`,
  ].filter((line): line is string => Boolean(line));
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  addrLines.forEach((line) => {
    doc.text(line, margin, y);
    y += 13;
  });

  y = Math.max(y + 16, 240);

  // Table header
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y - 14, pageWidth - margin * 2, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('ITEM / SKU', margin + 8, y + 2);
  doc.text('QTY', pageWidth - 210, y + 2, { align: 'right' });
  doc.text('UNIT PRICE', pageWidth - 130, y + 2, { align: 'right' });
  doc.text('TOTAL', pageWidth - margin - 8, y + 2, { align: 'right' });
  y += 24;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  for (const item of order.items) {
    const label = item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name;
    doc.text(label.slice(0, 48), margin + 8, y);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`SKU: ${item.sku}`, margin + 8, y + 11);
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(item.quantity), pageWidth - 210, y, { align: 'right' });
    doc.text(pdfMoney(item.unitPrice), pageWidth - 130, y, { align: 'right' });
    doc.text(pdfMoney(item.lineTotal), pageWidth - margin - 8, y, { align: 'right' });
    y += 28;
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y - 8, pageWidth - margin, y - 8);
  }

  y += 10;
  const summaryX = pageWidth - 220;
  const valX = pageWidth - margin - 8;
  const summaryRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9.5);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, summaryX, y);
    doc.text(val, valX, y, { align: 'right' });
    y += bold ? 20 : 16;
  };

  summaryRow('Subtotal', pdfMoney(order.subtotal));
  if (order.discountAmount > 0) {
    summaryRow(`Coupon (${order.couponCode || 'DISCOUNT'})`, `- ${pdfMoney(order.discountAmount)}`);
  }
  summaryRow('Shipping', order.shippingCharge === 0 ? 'Free' : pdfMoney(order.shippingCharge));
  summaryRow(`GST Included (${settings.gstRatePercent}%)`, pdfMoney(order.taxAmount));
  doc.setDrawColor(203, 213, 225);
  doc.line(summaryX, y - 8, pageWidth - margin, y - 8);
  y += 4;
  summaryRow('Total Payable', pdfMoney(order.totalAmount), true);

  if (order.razorpayPaymentId) {
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Razorpay Payment Ref: ${order.razorpayPaymentId}`, margin, y);
  }

  // Footer
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'This is a computer-generated GST tax invoice. Thank you for shopping with OSMSKART.',
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 36,
    { align: 'center' }
  );

  doc.save(`${order.orderNumber}-invoice.pdf`);
}
