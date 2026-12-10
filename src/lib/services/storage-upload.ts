import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { getClientStorage } from '#lib/firebase/client';

export async function uploadImageToStorage(
	file: File,
	folder: 'products' | 'banners'
): Promise<string> {
	const storage = getClientStorage();
	if (!storage) {
		throw new Error('Firebase Storage is not configured. Check your .env keys.');
	}

	if (!file.type.startsWith('image/')) {
		throw new Error('Only image files (JPG, PNG, WebP, AVIF) are supported.');
	}

	if (file.size > 5 * 1024 * 1024) {
		throw new Error('Image size must be 5 MB or less.');
	}

	const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
	const objectPath = `${folder}/${Date.now()}-${safeName}`;
	const storageRef = ref(storage, objectPath);

	await uploadBytes(storageRef, file, { contentType: file.type });
	return getDownloadURL(storageRef);
}

