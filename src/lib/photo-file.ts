const SIZE = 192;
/** 縮小後の画像データの上限（文字数）。これを超えるものは保存しない */
export const MAX_PHOTO_LENGTH = 60_000;
export const isPhotoData = (value: string) => value.length <= MAX_PHOTO_LENGTH && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value);

/** 選んだ写真を、中央で正方形に切り抜いて小さな JPEG にする。描き直すので撮影場所などの記録は残らない */
export async function toIconPhoto(file: File): Promise<string> {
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
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("写真を読み込めませんでした。");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, SIZE, SIZE);
  context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return canvas.toDataURL("image/jpeg", 0.82);
}
