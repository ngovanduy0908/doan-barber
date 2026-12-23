const FRAME_ID = "print-ticket";
const AUTO_KEY = "queue-auto-print";

/** In phiếu số ngay tại trang này, không mở thêm tab. Trang /ticket tự gọi lệnh in khi tải xong */
export function printTicket(id: string) {
  document.getElementById(FRAME_ID)?.remove();
  const frame = document.createElement("iframe");
  frame.id = FRAME_ID;
  frame.title = "Bản in số thứ tự";
  frame.tabIndex = -1;
  // Để ngoài màn hình chứ không ẩn hẳn: ẩn thì không đo được chiều cao giấy
  frame.style.cssText = "position:fixed;top:0;right:100%;width:480px;height:800px;border:0";
  frame.src = `/ticket/${id}?print=1`;
  document.body.append(frame);
}

/** Nhớ riêng từng máy: máy quầy có máy in thì tự in, điện thoại của thợ thì mặc định không */
export function readAutoPrint() {
  try {
    const saved = localStorage.getItem(AUTO_KEY);
    if (saved) return saved === "1";
  } catch {} // trình duyệt chặn lưu thì dùng mặc định
  return matchMedia("(pointer: fine)").matches;
}
export function saveAutoPrint(on: boolean) {
  try {
    localStorage.setItem(AUTO_KEY, on ? "1" : "0");
  } catch {}
}
