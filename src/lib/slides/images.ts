// 自由編集で足す画像の置き場所。ブラウザ（アップロードと表示）とサーバー（pptx に貼る）の両方で使う

// 画像を置く Storage のバケット（0123）。非公開で、本人のフォルダだけ読み書きできる
export const IMAGE_BUCKET = "slideapp-images";

// 取り込める画像（pptx に貼れる形式）と、1枚の大きさの上限
export const IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif" } as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// バケットの中のキー。先頭のフォルダを user_id にする（ポリシーがここで本人に絞る）
export function imagePath(userId: string, id: string, type: keyof typeof IMAGE_TYPES): string {
  return `${userId}/${id}.${IMAGE_TYPES[type]}`;
}

// 画像を取り込めるか確かめる。取り込めなければ画面に出す理由を返す
export function checkImage(file: { type: string; size: number }): string | null {
  if (!(file.type in IMAGE_TYPES)) return "取り込めるのは PNG・JPEG・GIF の画像だけです。";
  if (file.size > MAX_IMAGE_BYTES) return "画像は5MBまでです。";
  return null;
}
