// An uploaded picture comes in two widths; its address names the wide one.
const isUpload = (src: string) => src.startsWith('/media/');

export const smallPicture = (src: string) =>
	isUpload(src) ? src.replace('-1200.webp', '-400.webp') : src;

export const pictureSet = (src: string) =>
	isUpload(src) ? `${smallPicture(src)} 400w, ${src} 1200w` : undefined;
