// Bỏ dấu, viết thường để tìm kiếm: "Phường Long Biên" -> "phuong long bien"
export const plainText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
