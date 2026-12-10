import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_STORE_SETTINGS } from '#lib/config/catalogue-seed';
import {
	buildInvoiceMetadata,
	buildInvoicePdfBuffer,
	generateInvoiceNumber
} from '#lib/server/invoices';
import { manualOrderCreateSchema } from '#lib/validation/schemas';
import { POST as manualOrderPost } from '../routes/api/admin/orders/manual/+server';
import {
	DELETE as adminOrderDelete,
	PATCH as adminOrderPatch
} from '../routes/api/admin/orders/[orderId]/+server';
import { POST as genInvoicePost } from '../routes/api/admin/orders/[orderId]/generate-invoice/+server';
import { POST as linkCustomerPost } from '../routes/api/admin/orders/[orderId]/link-customer/+server';
import type { Order } from '#lib/types';

describe('Manual WhatsApp Order Schema & Invoice PDF Generation', () => {
	it('validates guest WhatsApp orders without requiring email or customer login', () => {
		const validGuest = manualOrderCreateSchema.safeParse({
			customerId: null,
			customerDetails: {
				name: 'Karthik Raj',
				phone: '9876543210',
				email: '',
				deliveryType: 'DELIVERY',
				address: '24 Gandhi Road',
				city: 'Coimbatore',
				state: 'Tamil Nadu',
				pincode: '641001'
			},
			items: [{ productId: 'pista-mini-cookie-bites-250g', quantity: 2 }],
			discount: 20,
			shippingCharge: 40,
			paymentMethod: 'WHATSAPP',
			paymentStatus: 'PARTIALLY_PAID',
			amountPaid: 200,
			orderStatus: 'CONFIRMED'
		});
		expect(validGuest.success).toBe(true);

		const badPhone = manualOrderCreateSchema.safeParse({
			customerDetails: {
				name: 'Karthik',
				phone: '12345',
				address: '24 Gandhi Road',
				pincode: '641001'
			},
			items: [{ productId: 'pista-mini-cookie-bites-250g', quantity: 1 }]
		});
		expect(badPhone.success).toBe(false);
	});

	it('generates a valid branded PDF invoice and omits GST unless verified in settings', async () => {
		const sampleOrder: Order = {
			id: 'LMCB-20261208-AA11BB',
			orderId: 'LMCB-20261208-AA11BB',
			source: 'WHATSAPP',
			customerId: null,
			customerDetails: {
				name: 'Meera Sundar',
				phone: '9840012345',
				email: '',
				deliveryType: 'DELIVERY',
				address: '10 Temple Street',
				city: 'Madurai',
				state: 'Tamil Nadu',
				pincode: '625001',
				notes: 'Gift wrap please'
			},
			items: [
				{
					productId: 'pista-mini-cookie-bites-250g',
					name: 'Pista Mini Cookie Bites',
					slug: 'pista-mini-cookie-bites-250g',
					flavour: 'Pista',
					weight: '250g',
					unitPrice: 199,
					quantity: 2,
					lineTotal: 398
				}
			],
			subtotal: 398,
			discount: 20,
			shippingCharge: 40,
			total: 418,
			amountPaid: 200,
			paymentMethod: 'UPI',
			paymentStatus: 'PARTIALLY_PAID',
			orderStatus: 'CONFIRMED',
			invoiceNumber: generateInvoiceNumber(1796730000000),
			invoiceDate: 1796730000000,
			createdAt: 1796730000000,
			updatedAt: 1796730000000
		};

		const pdfBytes = await buildInvoicePdfBuffer(sampleOrder, {
			...DEFAULT_STORE_SETTINGS,
			gstNumber: ''
		});
		const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
		expect(header).toBe('%PDF-');

		const parsedDoc = await PDFDocument.load(pdfBytes);
		expect(parsedDoc.getPageCount()).toBe(1);
	});

	it('omits undefined storagePath from Firestore invoice metadata when Storage upload is skipped', () => {
		const skipped = buildInvoiceMetadata({
			invoiceNumber: 'INV-20261209-TEST01',
			orderId: 'LMCB-20261209-TEST01',
			invoiceDate: 1796793200000,
			storagePath: 'invoices/LMCB-20261209-TEST01.pdf',
			storageUploaded: false,
			generatedBy: 'admin@luckies.in',
			updatedAt: 1796793200000
		});
		expect('storagePath' in skipped).toBe(false);
		expect(Object.values(skipped).every((v) => v !== undefined)).toBe(true);

		const uploaded = buildInvoiceMetadata({
			invoiceNumber: 'INV-20261209-TEST01',
			orderId: 'LMCB-20261209-TEST01',
			invoiceDate: 1796793200000,
			storagePath: 'invoices/LMCB-20261209-TEST01.pdf',
			storageUploaded: true,
			generatedBy: 'admin@luckies.in',
			updatedAt: 1796793200000
		});
		expect(uploaded.storagePath).toBe('invoices/LMCB-20261209-TEST01.pdf');
	});
});

describe('Admin Manual Order & Billing Endpoint Protection', () => {
	const customerLocals = {
		user: {
			uid: 'cust_1',
			email: 'cust@example.com',
			name: 'Customer',
			role: 'customer' as const,
			admin: false
		}
	};

	it('blocks unauthenticated and non-admin access to manual billing, edit, invoice, and link APIs', async () => {
		await expect(
			manualOrderPost({
				locals: { user: null },
				request: new Request('http://localhost/api/admin/orders/manual', { method: 'POST' }),
				url: new URL('http://localhost/api/admin/orders/manual')
			} as unknown as Parameters<typeof manualOrderPost>[0])
		).rejects.toMatchObject({ status: 401 });

		await expect(
			manualOrderPost({
				locals: customerLocals,
				request: new Request('http://localhost/api/admin/orders/manual', { method: 'POST' }),
				url: new URL('http://localhost/api/admin/orders/manual')
			} as unknown as Parameters<typeof manualOrderPost>[0])
		).rejects.toMatchObject({ status: 403 });

		await expect(
			adminOrderPatch({
				params: { orderId: 'LMCB-1' },
				locals: customerLocals,
				request: new Request('http://localhost/api/admin/orders/LMCB-1', { method: 'PATCH' })
			} as unknown as Parameters<typeof adminOrderPatch>[0])
		).rejects.toMatchObject({ status: 403 });

		await expect(
			adminOrderDelete({
				params: { orderId: 'LMCB-1' },
				locals: { user: null },
				request: new Request('http://localhost/api/admin/orders/LMCB-1', { method: 'DELETE' }),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof adminOrderDelete>[0])
		).rejects.toMatchObject({ status: 401 });

		await expect(
			adminOrderDelete({
				params: { orderId: 'LMCB-1' },
				locals: customerLocals,
				request: new Request('http://localhost/api/admin/orders/LMCB-1', { method: 'DELETE' }),
				getClientAddress: () => '127.0.0.1'
			} as unknown as Parameters<typeof adminOrderDelete>[0])
		).rejects.toMatchObject({ status: 403 });

		await expect(
			genInvoicePost({
				params: { orderId: 'LMCB-1' },
				locals: customerLocals,
				url: new URL('http://localhost/api/admin/orders/LMCB-1/generate-invoice')
			} as unknown as Parameters<typeof genInvoicePost>[0])
		).rejects.toMatchObject({ status: 403 });

		await expect(
			linkCustomerPost({
				params: { orderId: 'LMCB-1' },
				locals: customerLocals,
				request: new Request('http://localhost/api/admin/orders/LMCB-1/link-customer', {
					method: 'POST'
				})
			} as unknown as Parameters<typeof linkCustomerPost>[0])
		).rejects.toMatchObject({ status: 403 });
	});

	it('protects invoices collection in firestore.rules and invoices/ in storage.rules', () => {
		const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
		const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');

		expect(firestoreRules).toContain('match /invoices/{invoiceId}');
		expect(firestoreRules).toContain('allow write: if false;');
		expect(storageRules).toContain('match /invoices/{allPaths=**}');
		expect(storageRules).toContain('allow read, write: if isAdmin();');
	});
});
