-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "provinceCode" INTEGER,
ADD COLUMN     "wardCode" INTEGER;


-- Bỏ chữ giữ chỗ của dữ liệu mẫu
UPDATE "Branch" SET "address" = NULL WHERE "address" = '(cập nhật địa chỉ)';
