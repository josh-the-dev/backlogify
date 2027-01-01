/* Long enough for a phone to ask where to put it */
const KEEP_MS = 60_000;

/** Hands a file made in the browser to its downloads. */
export function saveFile(file: File) {
	const url = URL.createObjectURL(file);
	const link = document.createElement("a");
	link.href = url;
	link.download = file.name;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), KEEP_MS);
}
