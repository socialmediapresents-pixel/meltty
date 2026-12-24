/** 写真の用途ごとの大きさ（px）と、画像データの上限（文字数） */
const PHOTO_KINDS = {
  icon: { width: 192, height: 192, max: 60_000 },
  thread: { width: 640, height: 480, max: 160_000 },
  post: { width: 480, height: 360, max: 80_000 },
} as const;
export type PhotoKind = keyof typeof PHOTO_KINDS;

export const isPhotoData = (value: string, kind: PhotoKind) => value.length <= PHOTO_KINDS[kind].max && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value);

/** 選んだ写真の中央を切り抜いて小さな JPEG にする。描き直すので撮影場所などの記録は残らない */
export async function toPhotoData(file: File, kind: PhotoKind): Promise<string> {
  const { width, height, max } = PHOTO_KINDS[kind];
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("写真を読み込めませんでした。"));
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = source;
  await image.decode().catch(() => {
    throw new Error("この写真は使えません。別の写真を選んでください。");
  });
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("写真を読み込めませんでした。");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
  // 細かい模様の写真は大きくなるので、上限に収まるまで画質を下げる
  for (const quality of [0.82, 0.65, 0.45, 0.25]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length <= max) return data;
  }
  throw new Error("写真が大きすぎます。別の写真を選んでください。");
}
