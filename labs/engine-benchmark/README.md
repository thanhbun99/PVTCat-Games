# Phòng thử engine PVTCat 1.0
- PlayCanvas 2.25.0 (MIT), Three.js r188 (MIT), GLB tự tạo dùng chung, không asset bên thứ ba.
- Không cần build: GLB đã tạo sẵn. generate-scene.mjs là mã tái tạo tùy chọn.
- Chỉ tải một engine mỗi lần, backend tự động hoặc WebGL2, độ phân giải cố định.
- Cùng camera, chuyển động tàu, vật liệu GLB, nguồn sáng tương đương về tham số; pipeline ánh sáng/tone mapping khác nhau nên hình ảnh không đồng nhất tuyệt đối. Không bóng đổ, phản chiếu động, hậu kỳ hay texture ngoài. Không so trực tiếp FPS với cảnh biển 0.8.1.
- 56988 tam giác, 37369 đỉnh, 25 primitive groups, 1256996 byte GLB.
- Benchmark 2 giây làm nóng + 10 giây camera xoay theo thời gian; FPS và P95 đo từ khoảng cách khung hình, không phải thời gian GPU thuần. Chỉ tính transfer quan sát được; heap JS không phải bộ nhớ GPU. Mở cảnh là thời gian từ navigation đến callback render đầu tiên (không đảm bảo GPU đã hoàn tất).
- Chưa kiểm thử trực tiếp trong trình duyệt/GPU. Không thay thế Hải Trình hoặc các lab trước.
