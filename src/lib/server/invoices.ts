import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { BRAND } from '#lib/config/brand';
import { getAdminDb, getAdminStorage } from '#lib/firebase/admin';
import { getStoreSettings } from '#lib/server/catalogue';
import type { InvoiceMetadata, Order, StoreSettings } from '#lib/types';

export function generateInvoiceNumber(createdAt = Date.now()): string {
	const d = new Date(createdAt);
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
	return `INV-${y}${m}${day}-${rand}`;
}

function formatPdfMoney(amount: number): string {
	return `Rs. ${Number(amount || 0).toLocaleString('en-IN', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}

function formatPdfDate(timestamp: number): string {
	if (!timestamp) return '-';
	return new Intl.DateTimeFormat('en-IN', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	}).format(new Date(timestamp));
}

// Keep PDF text strictly WinAnsi-safe for standard PDF fonts
function sanitizeWinAnsi(text: string): string {
	return String(text ?? '')
		.replace(/₹/g, 'Rs. ')
		.replace(/[^\x20-\x7E]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function wrapWinAnsi(text: string, maxChars: number): string[] {
	const clean = sanitizeWinAnsi(text);
	if (!clean) return [];
	const words = clean.split(' ');
	const lines: string[] = [];
	let current = '';
	for (const word of words) {
		if (!current) {
			current = word;
		} else if (current.length + 1 + word.length <= maxChars) {
			current += ` ${word}`;
		} else {
			lines.push(current);
			current = word;
		}
	}
	if (current) lines.push(current);
	return lines;
}

function numberToIndianWords(num: number): string {
	const whole = Math.floor(Math.max(0, Number(num || 0)));
	const paise = Math.round((Math.max(0, Number(num || 0)) - whole) * 100);
	if (whole === 0 && paise === 0) return 'Indian Rupees Zero Only';

	const ones = [
		'', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
		'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
		'Seventeen', 'Eighteen', 'Nineteen'
	];
	const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

	const twoDigits = (n: number): string => {
		if (n === 0) return '';
		if (n < 20) return ones[n];
		return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
	};

	const threeDigits = (n: number): string => {
		if (n === 0) return '';
		const h = Math.floor(n / 100);
		const rem = n % 100;
		return `${h ? `${ones[h]} Hundred` : ''}${h && rem ? ' ' : ''}${twoDigits(rem)}`;
	};

	const parts: string[] = [];
	const crore = Math.floor(whole / 10000000);
	const lakh = Math.floor((whole % 10000000) / 100000);
	const thousand = Math.floor((whole % 100000) / 1000);
	const rest = whole % 1000;

	if (crore) parts.push(`${twoDigits(crore)} Crore`);
	if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
	if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
	if (rest) parts.push(threeDigits(rest));

	const rupeesText = parts.length > 0 ? `Indian Rupees ${parts.join(' ')}` : 'Indian Rupees Zero';
	if (paise > 0) {
		return `${rupeesText} and ${twoDigits(paise)} Paise Only`;
	}
	return `${rupeesText} Only`;
}

export async function buildInvoicePdfBuffer(
	order: Order,
	settings: StoreSettings
): Promise<Uint8Array> {
	const pdfDoc = await PDFDocument.create();
	const page = pdfDoc.addPage([595.28, 841.89]); // Single A4 portrait sheet
	const { width, height } = page.getSize();

	const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
	const serifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
	const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
	const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

	const burgundy = rgb(0.361, 0.086, 0.149);
	const cream = rgb(0.969, 0.945, 0.902);
	const softOffwhite = rgb(0.988, 0.98, 0.969);
	const gold = rgb(0.776, 0.624, 0.329);
	const goldDark = rgb(0.604, 0.459, 0.196);
	const ink = rgb(0.133, 0.094, 0.102);
	const muted = rgb(0.396, 0.337, 0.349);
	const border = rgb(0.863, 0.808, 0.741);
	const rowRule = rgb(0.918, 0.882, 0.839);
	const white = rgb(1, 1, 1);

	const statusColors: Record<string, { bg: ReturnType<typeof rgb>; fg: ReturnType<typeof rgb> }> = {
		PAID: { bg: rgb(0.902, 0.965, 0.925), fg: rgb(0.063, 0.424, 0.247) },
		PARTIALLY_PAID: { bg: rgb(0.996, 0.953, 0.835), fg: rgb(0.659, 0.396, 0.024) },
		REFUNDED: { bg: rgb(0.945, 0.949, 0.961), fg: rgb(0.282, 0.314, 0.376) },
		PENDING: { bg: cream, fg: burgundy }
	};
	const payPalette = statusColors[order.paymentStatus] ?? statusColors.PENDING;

	const framePad = 18;
	const innerPad = framePad + 4;
	const innerWidth = width - innerPad * 2;
	const margin = 36;
	const contentWidth = width - margin * 2;
	const invoiceNumber = order.invoiceNumber || generateInvoiceNumber(order.createdAt);
	const invoiceDate = order.invoiceDate || order.createdAt || Date.now();

	// Crisp double-framed A4 stationery sheet
	page.drawRectangle({
		x: framePad,
		y: framePad,
		width: width - framePad * 2,
		height: height - framePad * 2,
		color: white,
		borderColor: border,
		borderWidth: 1
	});
	page.drawRectangle({
		x: innerPad,
		y: innerPad,
		width: innerWidth,
		height: height - innerPad * 2,
		color: white,
		borderColor: gold,
		borderWidth: 0.55
	});

	// Top Crown Bars (Deep Burgundy + Soft Gold)
	const frameTop = height - innerPad;
	page.drawRectangle({
		x: innerPad,
		y: frameTop - 8,
		width: innerWidth,
		height: 8,
		color: burgundy
	});
	page.drawRectangle({
		x: innerPad,
		y: frameTop - 10.5,
		width: innerWidth,
		height: 2.5,
		color: gold
	});

	// Clean Pure-White Editorial Header (seamless backdrop for round Lukies mascot logo)
	const headerTop = frameTop - 10.5;
	const headerHeight = 104;
	const headerBottom = headerTop - headerHeight;
	page.drawLine({
		start: { x: margin, y: headerBottom },
		end: { x: width - margin, y: headerBottom },
		thickness: 1.1,
		color: gold
	});

	// Embed official Luckies logo directly onto white header (no harsh cutout box)
	let logoDrawn = false;
	for (const candidate of [
		path.resolve(process.cwd(), 'static/images/shop-logo.jpg'),
		path.resolve(process.cwd(), 'build/client/images/shop-logo.jpg')
	]) {
		try {
			const logoBytes = await fs.readFile(candidate);
			const embeddedLogo = await pdfDoc.embedJpg(logoBytes);
			const logoSize = 76;
			const logoX = margin;
			const logoY = headerBottom + (headerHeight - logoSize) / 2;
			page.drawImage(embeddedLogo, {
				x: logoX,
				y: logoY,
				width: logoSize,
				height: logoSize
			});
			logoDrawn = true;
			break;
		} catch {
			// Fall back to circular monogram if file missing
		}
	}

	if (!logoDrawn) {
		const logoCx = margin + 30;
		const logoCy = headerBottom + headerHeight / 2;
		page.drawCircle({
			x: logoCx,
			y: logoCy,
			size: 28,
			borderColor: gold,
			borderWidth: 1.5,
			color: burgundy
		});
		page.drawText('L', {
			x: logoCx - 8,
			y: logoCy - 8,
			size: 24,
			font: serifBold,
			color: gold
		});
	}

	const brandTextX = logoDrawn ? margin + 88 : margin + 68;
	page.drawText(sanitizeWinAnsi(settings.legalEntityName || BRAND.name), {
		x: brandTextX,
		y: headerTop - 30,
		size: 18.5,
		font: serifBold,
		color: burgundy
	});
	page.drawText(sanitizeWinAnsi(BRAND.tagline), {
		x: brandTextX,
		y: headerTop - 46,
		size: 10.5,
		font: serifItalic,
		color: goldDark
	});
	page.drawText(sanitizeWinAnsi(BRAND.businessType), {
		x: brandTextX,
		y: headerTop - 63,
		size: 8.5,
		font: sans,
		color: muted
	});
	page.drawText(
		sanitizeWinAnsi(`WhatsApp: ${BRAND.whatsappDisplay}  |  IG: ${BRAND.instagramHandle}`),
		{
			x: brandTextX,
			y: headerTop - 78,
			size: 8.5,
			font: sansBold,
			color: ink
		}
	);

	// Right-aligned INVOICE title, numbers & payment status pill
	const rightEdge = width - margin;
	const invTitle = 'INVOICE';
	page.drawText(invTitle, {
		x: rightEdge - serifBold.widthOfTextAtSize(invTitle, 23),
		y: headerTop - 30,
		size: 23,
		font: serifBold,
		color: burgundy
	});

	const invLine = sanitizeWinAnsi(`No: ${invoiceNumber}`);
	page.drawText(invLine, {
		x: rightEdge - sansBold.widthOfTextAtSize(invLine, 9.5),
		y: headerTop - 47,
		size: 9.5,
		font: sansBold,
		color: ink
	});

	const ordLine = sanitizeWinAnsi(`Order: ${order.orderId}`);
	page.drawText(ordLine, {
		x: rightEdge - sans.widthOfTextAtSize(ordLine, 8.6),
		y: headerTop - 61,
		size: 8.6,
		font: sans,
		color: muted
	});

	const srcLabel = order.source || (order.paymentMethod === 'WHATSAPP' ? 'WHATSAPP' : 'WEBSITE');
	const payLabel = sanitizeWinAnsi(`${order.paymentStatus.replace(/_/g, ' ')}  |  ${srcLabel}`);
	const pillTextW = sansBold.widthOfTextAtSize(payLabel, 7.6);
	const pillW = pillTextW + 16;
	const pillH = 16;
	const pillY = headerTop - 84;
	page.drawRectangle({
		x: rightEdge - pillW,
		y: pillY,
		width: pillW,
		height: pillH,
		color: payPalette.bg,
		borderColor: payPalette.fg,
		borderWidth: 0.65
	});
	page.drawText(payLabel, {
		x: rightEdge - pillW + 8,
		y: pillY + 5.2,
		size: 7.6,
		font: sansBold,
		color: payPalette.fg
	});

	// Billed From & Billed To Cards
	const cardsTop = headerBottom - 14;
	const cardsHeight = 108;
	const cardGap = 14;
	const cardW = (contentWidth - cardGap) / 2;
	const leftCardX = margin;
	const rightCardX = margin + cardW + cardGap;

	for (const cardX of [leftCardX, rightCardX]) {
		page.drawRectangle({
			x: cardX,
			y: cardsTop - cardsHeight,
			width: cardW,
			height: cardsHeight,
			color: softOffwhite,
			borderColor: border,
			borderWidth: 0.75
		});
		page.drawRectangle({
			x: cardX,
			y: cardsTop - cardsHeight,
			width: 3,
			height: cardsHeight,
			color: burgundy
		});
	}

	page.drawText('BILLED FROM', {
		x: leftCardX + 12,
		y: cardsTop - 16,
		size: 8,
		font: sansBold,
		color: burgundy
	});
	page.drawText('BILLED / DELIVERED TO', {
		x: rightCardX + 12,
		y: cardsTop - 16,
		size: 8,
		font: sansBold,
		color: burgundy
	});

	let leftY = cardsTop - 32;
	const drawLeft = (text: string, bold = false) => {
		for (const line of wrapWinAnsi(text, 42)) {
			if (leftY < cardsTop - cardsHeight + 8) break;
			page.drawText(line, {
				x: leftCardX + 12,
				y: leftY,
				size: bold ? 9.5 : 8.4,
				font: bold ? sansBold : sans,
				color: bold ? ink : muted
			});
			leftY -= 12;
		}
	};

	drawLeft(settings.legalEntityName || BRAND.name, true);
	if (settings.storeAddress) drawLeft(settings.storeAddress);
	if (settings.supportEmail) drawLeft(`Email: ${settings.supportEmail}`);
	drawLeft(`WhatsApp: ${BRAND.whatsappDisplay}`);
	if (settings.fssaiNumber) drawLeft(`FSSAI: ${settings.fssaiNumber}`);
	if (settings.gstNumber && settings.gstNumber.trim()) {
		drawLeft(`GSTIN: ${settings.gstNumber.trim()}`);
	}

	let rightY = cardsTop - 32;
	const drawRight = (text: string, bold = false) => {
		for (const line of wrapWinAnsi(text, 42)) {
			if (rightY < cardsTop - cardsHeight + 8) break;
			page.drawText(line, {
				x: rightCardX + 12,
				y: rightY,
				size: bold ? 9.5 : 8.4,
				font: bold ? sansBold : sans,
				color: bold ? ink : muted
			});
			rightY -= 12;
		}
	};

	drawRight(order.customerDetails.name, true);
	drawRight(`Mobile / WhatsApp: ${order.customerDetails.phone}`);
	if (order.customerDetails.email) drawRight(`Email: ${order.customerDetails.email}`);
	if (order.customerDetails.deliveryType === 'PICKUP') {
		drawRight('Fulfilment: Store Pickup');
	} else {
		const addrLine = [
			order.customerDetails.address,
			order.customerDetails.city,
			order.customerDetails.state
		]
			.filter(Boolean)
			.join(', ');
		if (addrLine) drawRight(addrLine);
		if (order.customerDetails.pincode) drawRight(`PIN Code: ${order.customerDetails.pincode}`);
	}

	// Balanced 4-Column Order Metadata Strip
	const stripTop = cardsTop - cardsHeight - 12;
	const stripH = 38;
	page.drawRectangle({
		x: margin,
		y: stripTop - stripH,
		width: contentWidth,
		height: stripH,
		color: cream,
		borderColor: border,
		borderWidth: 0.75
	});

	const quarterW = contentWidth / 4;
	const metaCols = [
		{ label: 'ORDER DATE', value: formatPdfDate(order.createdAt), highlight: false },
		{ label: 'INVOICE DATE', value: formatPdfDate(invoiceDate), highlight: false },
		{ label: 'ORDER STATUS', value: order.orderStatus, highlight: true },
		{ label: 'PAYMENT METHOD', value: order.paymentMethod, highlight: true }
	];

	for (const [idx, col] of metaCols.entries()) {
		const colStartX = margin + idx * quarterW;
		if (idx > 0) {
			page.drawLine({
				start: { x: colStartX, y: stripTop - 6 },
				end: { x: colStartX, y: stripTop - stripH + 6 },
				thickness: 0.5,
				color: border
			});
		}
		page.drawText(col.label, {
			x: colStartX + 10,
			y: stripTop - 13,
			size: 7.1,
			font: sansBold,
			color: burgundy
		});
		page.drawText(sanitizeWinAnsi(col.value).slice(0, 22), {
			x: colStartX + 10,
			y: stripTop - 27,
			size: 8.6,
			font: col.highlight ? sansBold : sans,
			color: idx === 3 ? burgundy : ink
		});
	}

	// Items Table (strictly fitted to actual rows so there are zero empty stretched grids, always on Page 1)
	const tableTop = stripTop - stripH - 14;
	const tableHeaderH = 26;
	const tableSummaryBarH = 24;
	const footerLineY = 92;
	const summaryH = 142;
	const summaryBottomTarget = footerLineY + 14;
	const summaryTopMax = summaryBottomTarget + summaryH; // 248
	const maxItemsBottom = summaryTopMax + 14; // 262

	const itemCount = Math.max(order.items.length, 1);
	const maxRowsArea = Math.max(60, tableTop - tableHeaderH - tableSummaryBarH - maxItemsBottom);
	const rowHeight = Math.min(28, Math.max(15, Math.floor(maxRowsArea / itemCount)));
	const actualRowsH = itemCount * rowHeight;
	const itemsEnd = tableTop - tableHeaderH - actualRowsH;
	const tableBottom = itemsEnd - tableSummaryBarH;
	const totalTableH = tableTop - tableBottom;

	// Outer table container & burgundy header
	page.drawRectangle({
		x: margin,
		y: tableBottom,
		width: contentWidth,
		height: totalTableH,
		color: white,
		borderColor: border,
		borderWidth: 0.85
	});
	page.drawRectangle({
		x: margin,
		y: tableTop - tableHeaderH,
		width: contentWidth,
		height: tableHeaderH,
		color: burgundy
	});

	const colX = {
		num: margin + 10,
		item: margin + 32,
		pack: margin + 272,
		qtyCenter: margin + 362,
		unitRight: margin + 440,
		totalRight: rightEdge - 10
	};

	const drawThLeft = (label: string, x: number) => {
		page.drawText(label, {
			x,
			y: tableTop - 16.5,
			size: 8.1,
			font: sansBold,
			color: white
		});
	};
	const drawThRight = (label: string, rx: number) => {
		page.drawText(label, {
			x: rx - sansBold.widthOfTextAtSize(label, 8.1),
			y: tableTop - 16.5,
			size: 8.1,
			font: sansBold,
			color: white
		});
	};

	drawThLeft('#', colX.num);
	drawThLeft('ITEM DESCRIPTION & FLAVOUR', colX.item);
	drawThLeft('PACK', colX.pack);
	page.drawText('QTY', {
		x: colX.qtyCenter - sansBold.widthOfTextAtSize('QTY', 8.1) / 2,
		y: tableTop - 16.5,
		size: 8.1,
		font: sansBold,
		color: white
	});
	drawThRight('UNIT PRICE', colX.unitRight);
	drawThRight('AMOUNT', colX.totalRight);

	let rowCursorY = tableTop - tableHeaderH;
	const fontSz = rowHeight < 20 ? 8.1 : 9;
	order.items.forEach((item, idx) => {
		const rowBottom = rowCursorY - rowHeight;
		if (idx % 2 === 1) {
			page.drawRectangle({
				x: margin + 0.5,
				y: rowBottom,
				width: contentWidth - 1,
				height: rowHeight,
				color: softOffwhite
			});
		}

		const textY = rowBottom + (rowHeight - fontSz) / 2 + 1.2;
		page.drawText(String(idx + 1), {
			x: colX.num,
			y: textY,
			size: fontSz,
			font: sans,
			color: muted
		});

		const itemLabel = sanitizeWinAnsi(`${item.name}${item.flavour ? ` (${item.flavour})` : ''}`).slice(
			0,
			42
		);
		page.drawText(itemLabel, {
			x: colX.item,
			y: textY,
			size: fontSz,
			font: sansBold,
			color: ink
		});
		page.drawText(sanitizeWinAnsi(item.weight).slice(0, 14), {
			x: colX.pack,
			y: textY,
			size: fontSz - 0.3,
			font: sans,
			color: muted
		});

		const qtyStr = String(item.quantity);
		page.drawText(qtyStr, {
			x: colX.qtyCenter - sansBold.widthOfTextAtSize(qtyStr, fontSz) / 2,
			y: textY,
			size: fontSz,
			font: sansBold,
			color: ink
		});

		const unitStr = formatPdfMoney(item.unitPrice);
		page.drawText(unitStr, {
			x: colX.unitRight - sans.widthOfTextAtSize(unitStr, fontSz),
			y: textY,
			size: fontSz,
			font: sans,
			color: ink
		});

		const lineStr = formatPdfMoney(item.lineTotal);
		page.drawText(lineStr, {
			x: colX.totalRight - sansBold.widthOfTextAtSize(lineStr, fontSz),
			y: textY,
			size: fontSz,
			font: sansBold,
			color: ink
		});

		page.drawLine({
			start: { x: margin, y: rowBottom },
			end: { x: rightEdge, y: rowBottom },
			thickness: 0.45,
			color: rowRule
		});
		rowCursorY = rowBottom;
	});

	// Crisp Table Footer Strip showing total items & pack count + items subtotal
	page.drawRectangle({
		x: margin + 0.5,
		y: tableBottom + 0.5,
		width: contentWidth - 1,
		height: tableSummaryBarH - 1,
		color: cream
	});
	const totalPacks = order.items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
	page.drawText(
		sanitizeWinAnsi(`Items: ${order.items.length}   |   Total Quantity: ${totalPacks}`),
		{
			x: margin + 12,
			y: tableBottom + 8.5,
			size: 8.3,
			font: sansBold,
			color: burgundy
		}
	);
	const subFootStr = sanitizeWinAnsi(`Items Subtotal: ${formatPdfMoney(order.subtotal)}`);
	page.drawText(subFootStr, {
		x: colX.totalRight - sansBold.widthOfTextAtSize(subFootStr, 8.6),
		y: tableBottom + 8.5,
		size: 8.6,
		font: sansBold,
		color: ink
	});

	// Anchor Summary & Optional Support Strip cleanly above the Footer so Page 1 feels balanced end-to-end
	const bannerH = 42;
	const bannerY = footerLineY + 12;
	const showSupportBanner = tableBottom - (bannerY + bannerH + 14 + 132) >= 16;
	const summaryBottomAnchor = showSupportBanner ? bannerY + bannerH + 12 : footerLineY + 14;
	const idealSummaryTop = summaryBottomAnchor + 142;
	const summaryTop = Math.min(idealSummaryTop, tableBottom - 14);
	const actualSummaryH = Math.max(118, summaryTop - summaryBottomAnchor);
	const notesW = 282;
	const totalsW = contentWidth - notesW - 14;
	const totalsX = margin + notesW + 14;

	// Left Box: Amount in Words + Order Notes & Fulfilment
	page.drawRectangle({
		x: margin,
		y: summaryTop - actualSummaryH,
		width: notesW,
		height: actualSummaryH,
		color: softOffwhite,
		borderColor: border,
		borderWidth: 0.75
	});

	page.drawText('AMOUNT IN WORDS', {
		x: margin + 12,
		y: summaryTop - 16,
		size: 7.5,
		font: sansBold,
		color: burgundy
	});

	let wordsY = summaryTop - 30;
	for (const line of wrapWinAnsi(numberToIndianWords(order.total), 45).slice(0, 2)) {
		page.drawText(line, {
			x: margin + 12,
			y: wordsY,
			size: 8.9,
			font: sansBold,
			color: ink
		});
		wordsY -= 12.5;
	}

	page.drawLine({
		start: { x: margin + 12, y: wordsY + 2 },
		end: { x: margin + notesW - 12, y: wordsY + 2 },
		thickness: 0.5,
		color: border
	});

	let noteCursorY = wordsY - 12;
	page.drawText('ORDER NOTES & FULFILMENT', {
		x: margin + 12,
		y: noteCursorY,
		size: 7.5,
		font: sansBold,
		color: burgundy
	});
	noteCursorY -= 13;

	const defaultNote = `${order.customerDetails.deliveryType === 'PICKUP' ? 'Store Pickup' : 'Home Delivery'} | Quote Order ID ${order.orderId} for support.`;
	const noteText = order.customerDetails.notes?.trim()
		? `${order.customerDetails.notes.trim()} (${order.customerDetails.deliveryType === 'PICKUP' ? 'Store Pickup' : 'Home Delivery'})`
		: defaultNote;
	for (const line of wrapWinAnsi(noteText, 46).slice(0, 4)) {
		if (noteCursorY < summaryTop - actualSummaryH + 10) break;
		page.drawText(line, {
			x: margin + 12,
			y: noteCursorY,
			size: 8.2,
			font: sans,
			color: muted
		});
		noteCursorY -= 11.5;
	}

	// Right Box: Billing Breakdown Card
	page.drawRectangle({
		x: totalsX,
		y: summaryTop - actualSummaryH,
		width: totalsW,
		height: actualSummaryH,
		color: cream,
		borderColor: gold,
		borderWidth: 0.85
	});

	let sumY = summaryTop - 20;
	const drawSummaryRow = (label: string, value: string, highlight = false) => {
		page.drawText(sanitizeWinAnsi(label), {
			x: totalsX + 12,
			y: sumY,
			size: 8.8,
			font: highlight ? sansBold : sans,
			color: highlight ? burgundy : muted
		});
		const cleanVal = sanitizeWinAnsi(value);
		page.drawText(cleanVal, {
			x: totalsX + totalsW - 12 - sansBold.widthOfTextAtSize(cleanVal, 8.8),
			y: sumY,
			size: 8.8,
			font: sansBold,
			color: highlight ? burgundy : ink
		});
		sumY -= 16;
	};

	drawSummaryRow('Subtotal', formatPdfMoney(order.subtotal));
	if (order.discount > 0) {
		drawSummaryRow(
			order.couponCode ? `Discount (${order.couponCode})` : 'Discount',
			`-${formatPdfMoney(order.discount)}`,
			true
		);
	}
	drawSummaryRow('Delivery Charge', formatPdfMoney(order.shippingCharge));

	// Generous breathing room before GRAND TOTAL highlight bar
	const totalBarH = 26;
	const totalBarY = sumY - 16;
	page.drawRectangle({
		x: totalsX + 8,
		y: totalBarY,
		width: totalsW - 16,
		height: totalBarH,
		color: burgundy
	});
	page.drawText('GRAND TOTAL', {
		x: totalsX + 16,
		y: totalBarY + 8.5,
		size: 9.8,
		font: sansBold,
		color: gold
	});
	const grandStr = formatPdfMoney(order.total);
	page.drawText(grandStr, {
		x: totalsX + totalsW - 16 - sansBold.widthOfTextAtSize(grandStr, 11),
		y: totalBarY + 8,
		size: 11,
		font: sansBold,
		color: white
	});

	const paidAmt =
		order.paymentStatus === 'PAID'
			? order.total
			: order.paymentStatus === 'PARTIALLY_PAID'
				? Number(order.amountPaid ?? 0)
				: 0;
	const balanceAmt = Math.max(0, Number(order.total) - paidAmt);

	sumY = totalBarY - 16;
	drawSummaryRow('Amount Paid', formatPdfMoney(paidAmt));
	if (balanceAmt > 0 && sumY > summaryTop - actualSummaryH + 6) {
		drawSummaryRow('Balance Due', formatPdfMoney(balanceAmt), true);
	}

	// Elegant Customer Care & Support Strip anchored just above footer when space permits
	if (showSupportBanner) {
		page.drawRectangle({
			x: margin,
			y: bannerY,
			width: contentWidth,
			height: bannerH,
			color: softOffwhite,
			borderColor: border,
			borderWidth: 0.65
		});
		page.drawText('ORDER & GIFTING SUPPORT', {
			x: margin + 12,
			y: bannerY + 26.5,
			size: 7.5,
			font: sansBold,
			color: burgundy
		});
		page.drawText(
			sanitizeWinAnsi(
				`Need changes or custom gift hampers? Reach us on WhatsApp at ${BRAND.whatsappDisplay} or Instagram ${BRAND.instagramHandle}.`
			),
			{
				x: margin + 12,
				y: bannerY + 12,
				size: 8.3,
				font: sans,
				color: muted
			}
		);
	}

	// Bottom Signature & Official Footer Strip anchored cleanly at bottom of Page 1
	page.drawLine({
		start: { x: margin, y: footerLineY },
		end: { x: rightEdge, y: footerLineY },
		thickness: 0.85,
		color: gold
	});

	page.drawText(sanitizeWinAnsi(`Thank you for choosing ${BRAND.name}!`), {
		x: margin,
		y: 72,
		size: 11,
		font: serifBold,
		color: burgundy
	});
	page.drawText(
		sanitizeWinAnsi(`WhatsApp ${BRAND.whatsappDisplay}  |  IG: ${BRAND.instagramHandle}`),
		{
			x: margin,
			y: 57,
			size: 8.2,
			font: sans,
			color: muted
		}
	);
	page.drawText(sanitizeWinAnsi(`Official 1-page invoice for Order ${order.orderId}.`), {
		x: margin,
		y: 44,
		size: 7.8,
		font: sans,
		color: muted
	});

	// Right-side Authorized Signatory
	const sigLineX1 = rightEdge - 155;
	page.drawText(sanitizeWinAnsi(`For ${BRAND.name}`), {
		x: sigLineX1 + 8,
		y: 74,
		size: 8,
		font: sansBold,
		color: ink
	});
	page.drawLine({
		start: { x: sigLineX1, y: 53 },
		end: { x: rightEdge, y: 53 },
		thickness: 0.75,
		color: muted
	});
	page.drawText('Authorized Signatory', {
		x: sigLineX1 + 32,
		y: 42,
		size: 8,
		font: sans,
		color: muted
	});

	return pdfDoc.save();
}

/** Builds Firestore-safe invoice metadata, omitting storagePath when Storage upload did not run. */
export function buildInvoiceMetadata(params: {
	invoiceNumber: string;
	orderId: string;
	invoiceDate: number;
	storagePath: string;
	storageUploaded: boolean;
	generatedBy: string;
	updatedAt: number;
}): InvoiceMetadata {
	return {
		invoiceNumber: params.invoiceNumber,
		orderId: params.orderId,
		invoiceDate: params.invoiceDate,
		...(params.storageUploaded ? { storagePath: params.storagePath } : {}),
		storageUploaded: params.storageUploaded,
		generatedBy: params.generatedBy,
		updatedAt: params.updatedAt
	};
}

export async function generateAndStoreInvoice(
	order: Order,
	generatedBy = 'system'
): Promise<{ pdfBytes: Uint8Array; metadata: InvoiceMetadata }> {
	const db = getAdminDb();
	const settings = await getStoreSettings();
	const now = Date.now();

	const invoiceNumber = order.invoiceNumber || generateInvoiceNumber(order.createdAt || now);
	const invoiceDate = order.invoiceDate || now;

	const enrichedOrder: Order = {
		...order,
		invoiceNumber,
		invoiceDate
	};

	const pdfBytes = await buildInvoicePdfBuffer(enrichedOrder, settings);
	const storagePath = `invoices/${order.orderId}.pdf`;
	let storageUploaded = false;

	// Upload securely to Firebase Storage if Storage bucket is enabled (graceful fallback on Spark plan)
	try {
		const storage = getAdminStorage();
		const bucket = storage.bucket();
		const file = bucket.file(storagePath);
		await file.save(Buffer.from(pdfBytes), {
			contentType: 'application/pdf',
			metadata: {
				cacheControl: 'private, max-age=3600',
				metadata: {
					orderId: order.orderId,
					invoiceNumber
				}
			}
		});
		storageUploaded = true;
	} catch (err) {
		console.warn('Firebase Storage invoice upload skipped/unavailable:', err instanceof Error ? err.message : err);
	}

	const metadata: InvoiceMetadata = buildInvoiceMetadata({
		invoiceNumber,
		orderId: order.orderId,
		invoiceDate,
		storagePath,
		storageUploaded,
		generatedBy,
		updatedAt: now
	});

	await Promise.all([
		db.collection('orders').doc(order.orderId).update({
			invoiceNumber,
			invoiceDate,
			...(storageUploaded ? { invoiceStoragePath: storagePath } : {}),
			updatedAt: now
		}),
		db.collection('invoices').doc(invoiceNumber).set(metadata, { merge: true })
	]);

	return { pdfBytes, metadata };
}
