"use client";

import { useState, useSyncExternalStore } from "react";

// Chia danh sách thành từng trang. Dùng cùng <PaginationBar {...paging} />.
// - storageKey: nhớ số dòng / trang người dùng đã chọn trên máy này
// - filterKey: chuỗi mô tả bộ lọc hiện tại, đổi bộ lọc thì tự về trang 1
export function usePagination<T>(items: T[], { storageKey, filterKey, sizes }: { storageKey: string; filterKey: string; sizes: readonly number[] }) {
  const [size, setSize] = useStoredSize(`page-size:${storageKey}`, sizes);
  const [position, setPosition] = useState({ page: 1, filterKey });

  const pageCount = Math.max(1, Math.ceil(items.length / size));
  // Kẹp lại khi danh sách ngắn đi (vd vừa xóa dòng cuối của trang cuối)
  const page = position.filterKey === filterKey ? Math.min(position.page, pageCount) : 1;
  const start = (page - 1) * size;

  return {
    pageItems: items.slice(start, start + size),
    paging: {
      page,
      pageCount,
      size,
      sizes,
      total: items.length,
      from: items.length ? start + 1 : 0,
      to: Math.min(start + size, items.length),
      onPageChange: (p: number) => setPosition({ page: p, filterKey }),
      // Đổi số dòng nhưng vẫn giữ người đang xem trong tầm mắt
      onSizeChange: (s: number) => {
        setSize(s);
        setPosition({ page: Math.floor(start / s) + 1, filterKey });
      },
    },
  };
}

export type Paging = ReturnType<typeof usePagination>["paging"];

const listeners = new Set<() => void>();

function useStoredSize(key: string, sizes: readonly number[]) {
  const fallback = sizes[1] ?? sizes[0];
  const size = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => {
      const saved = Number(readStorage(key));
      return sizes.includes(saved) ? saved : fallback;
    },
    () => fallback,
  );
  const setSize = (s: number) => {
    memory.set(key, String(s));
    try {
      localStorage.setItem(key, String(s));
    } catch {} // trình duyệt chặn lưu trữ: vẫn đổi được, chỉ là không nhớ lần sau
    listeners.forEach((l) => l());
  };
  return [size, setSize] as const;
}

const memory = new Map<string, string>();
function readStorage(key: string) {
  if (memory.has(key)) return memory.get(key);
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
