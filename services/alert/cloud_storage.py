"""
cloud_storage.py
-----------------
Upload ảnh cảnh báo lên Cloudinary (dịch vụ lưu trữ ảnh trên mây).
Đây là tính năng TUỲ CHỌN - nếu không cấu hình cloud_name / upload_preset,
hoặc chưa cài thư viện `cloudinary`, hệ thống vẫn chạy bình thường, chỉ là
ảnh sẽ chỉ được lưu local (trong thư mục captures/).
"""

import os

import config

try:
  import cloudinary
  import cloudinary.uploader
except Exception:
  cloudinary = None


def upload_to_cloudinary(file_path, public_id):
  if cloudinary is None:
    return None

  cloud_name = os.getenv('CLOUDINARY_CLOUD_NAME', config.CLOUDINARY_CLOUD_NAME)
  upload_preset = os.getenv(
      'CLOUDINARY_UPLOAD_PRESET', config.CLOUDINARY_UPLOAD_PRESET
  )
  if not cloud_name or not upload_preset:
    print('Cloudinary chưa được cấu hình; lưu ảnh local thay vì upload.')
    return None

  try:
    result = cloudinary.uploader.unsigned_upload(
        file_path,
        upload_preset,
        cloud_name=cloud_name,
        folder='pose_alerts',
        public_id=public_id,
        resource_type='image',
    )
    print(f'Đã upload ảnh cảnh báo lên Cloudinary: {result.get("secure_url")}')
    return result
  except Exception as exc:
    print(f'Lỗi upload Cloudinary: {exc}')
    return None
