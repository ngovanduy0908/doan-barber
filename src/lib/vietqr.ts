// Tạo nội dung mã VietQR (chuẩn EMVCo của NAPAS) ngay trên máy, không gửi số tài khoản cho bên thứ ba
export const BANKS: { bin: number; name: string }[] = [
  [970436, "Vietcombank"], [970415, "VietinBank"], [970418, "BIDV"], [970405, "Agribank"], [970422, "MBBank"], [970407, "Techcombank"],
  [970416, "ACB"], [970432, "VPBank"], [970423, "TPBank"], [970403, "Sacombank"], [970437, "HDBank"], [970441, "VIB"], [970443, "SHB"],
  [970448, "OCB"], [970426, "MSB"], [970431, "Eximbank"], [970440, "SeABank"], [970449, "LPBank"], [970428, "NamABank"], [970425, "ABBANK"],
  [970412, "PVcomBank"], [970409, "BacABank"], [970427, "VietABank"], [970452, "KienLongBank"], [970454, "VietCapitalBank (BVBank)"],
  [970429, "SCB"], [970400, "SaigonBank"], [970419, "NCB"], [970430, "PGBank"], [970433, "VietBank"], [970438, "BaoVietBank"],
  [970446, "Co-opBank"], [970414, "MBV"], [970424, "ShinhanBank"], [970434, "IndovinaBank"], [970457, "Woori"], [422589, "CIMB"],
  [546034, "CAKE"], [546035, "Ubank"], [963388, "Timo"],
].map(([bin, name]) => ({ bin: bin as number, name: name as string }));

export type BankAccount = { bin: string; account: string; name: string };

const field = (id: string, value: string) => id + String(value.length).padStart(2, "0") + value;

export function vietQrPayload({ bin, account }: Pick<BankAccount, "bin" | "account">, amount: number, content: string) {
  const receiver = field("00", bin) + field("01", account);
  const body =
    field("00", "01") +
    field("01", "12") + // mã dùng một lần, có sẵn số tiền
    field("38", field("00", "A000000727") + field("01", receiver) + field("02", "QRIBFTTA")) +
    field("53", "704") +
    field("54", String(amount)) +
    field("58", "VN") +
    field("62", field("08", content)) +
    "6304";
  return body + crc16(body);
}

// CRC-16/CCITT-FALSE
function crc16(text: string) {
  let crc = 0xffff;
  for (const ch of text) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
