import { defineEnvVars } from '@sveltejs/kit/env';

const optionalString = (value: string | undefined): string => value ?? '';

export const variables = defineEnvVars({
	PUBLIC_SITE_URL: {
		public: true,
		schema: optionalString,
		description: 'Canonical public URL for SEO sitemap and Open Graph tags'
	},
	PUBLIC_FIREBASE_API_KEY: {
		public: true,
		schema: optionalString
	},
	PUBLIC_FIREBASE_AUTH_DOMAIN: {
		public: true,
		schema: optionalString
	},
	PUBLIC_FIREBASE_PROJECT_ID: {
		public: true,
		schema: optionalString
	},
	PUBLIC_FIREBASE_STORAGE_BUCKET: {
		public: true,
		schema: optionalString
	},
	PUBLIC_FIREBASE_MESSAGING_SENDER_ID: {
		public: true,
		schema: optionalString
	},
	PUBLIC_FIREBASE_APP_ID: {
		public: true,
		schema: optionalString
	},
	PUBLIC_RAZORPAY_KEY_ID: {
		public: true,
		schema: optionalString
	},
	FIREBASE_PROJECT_ID: {
		public: false,
		schema: optionalString
	},
	FIREBASE_CLIENT_EMAIL: {
		public: false,
		schema: optionalString
	},
	FIREBASE_PRIVATE_KEY: {
		public: false,
		schema: optionalString
	},
	ADMIN_EMAILS: {
		public: false,
		schema: optionalString
	},
	ORDER_TOKEN_SECRET: {
		public: false,
		schema: optionalString,
		description: 'Dedicated HMAC secret for order tracking and PDF invoice links'
	},
	RAZORPAY_KEY_ID: {
		public: false,
		schema: optionalString
	},
	RAZORPAY_KEY_SECRET: {
		public: false,
		schema: optionalString
	},
	RAZORPAY_WEBHOOK_SECRET: {
		public: false,
		schema: optionalString
	},
	ADMIN_WHATSAPP_NUMBER: {
		public: false,
		schema: optionalString,
		description: 'Owner WhatsApp number in country-code format (e.g. 919629508118) for new order alerts'
	},
	WHATSAPP_CLOUD_ACCESS_TOKEN: {
		public: false,
		schema: optionalString
	},
	WHATSAPP_CLOUD_PHONE_NUMBER_ID: {
		public: false,
		schema: optionalString
	},
	WHATSAPP_CLOUD_TEMPLATE_NAME: {
		public: false,
		schema: optionalString
	},
	CALLMEBOT_WHATSAPP_APIKEY: {
		public: false,
		schema: optionalString
	},
	ORDER_NOTIFY_WEBHOOK_URL: {
		public: false,
		schema: optionalString
	}
});

