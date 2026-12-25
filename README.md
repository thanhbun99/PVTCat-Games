# PVTCat Games

## Hải Trình — Alpha 0.3.0

Game hải trình 3D bằng tiếng Việt: lái tàu qua quần đảo, thu thập 8 kho báu và chiến đấu với 4 tàu hải tặc. Chế độ **Khám phá** cho phép đi dạo và thu thập kho báu mà không có tàu địch.

**Chơi:** https://thanhbun99.github.io/PVTCat-Games/

Đường dẫn riêng của game: https://thanhbun99.github.io/PVTCat-Games/games/hai-trinh/

### Điều khiển

| Phím | Thao tác |
| --- | --- |
| W / ↑ | Tiến |
| S / ↓ | Lùi |
| A / ←, D / → | Rẽ trái, phải theo hướng mũi tàu |
| Space | Bắn đại bác phía trước |
| Esc | Tạm dừng / tiếp tục |
| M | Phóng to / thu nhỏ hải đồ |

Thiết bị cảm ứng có nút tiến/lùi/rẽ và bắn; hỗ trợ giữ nhiều nút cùng lúc. Hải đồ: tàu của bạn màu trắng, kho báu vàng, hải tặc đỏ. Máu ban đầu 100%; mỗi đạn địch gây 10 sát thương; mỗi tàu địch chịu 3 phát bắn. Kho báu +100 điểm, đánh chìm tàu +150 điểm. Thu đủ 8 kho báu sẽ hoàn thành chế độ Ra khơi.

### Phiên bản hiện tại

- Biển có độ cao sóng, ánh sáng phản quang mô phỏng, nước nông và bọt ven bờ; vệt nước tàu giữ trên mặt biển.
- Đảo có làng ven biển, cầu cảng, cây, hải đăng, cối xay gió và thác nước.
- Tàu có thân gỗ, boong, dây buồm, cửa sổ, đại bác; buồm và cờ chuyển động.
- Chọn Bình minh / Nắng / Hoàng hôn / Đêm / Giông. Giông có mưa và chớp nhẹ, không đổi độ khó.
- Bản đồ nhỏ, hướng la bàn, hiệu ứng bắn/trúng đạn/nước bắn và tàu chìm.
- Âm thanh môi trường và hiệu ứng được tạo trong trình duyệt. Mặc định tắt; chỉ khởi động sau thao tác người dùng.
- Ba mức đồ họa: Thấp / Cân bằng / Cao. Cân bằng là mặc định. FPS hiển thị trên màn hình đủ rộng; tốc độ thực tế phụ thuộc thiết bị.
- Tạm dừng khi đổi tab hoặc mất focus; chế độ tạm dừng có cài đặt hình ảnh/âm thanh.
- Lưu tùy chọn đồ họa, bầu trời và âm thanh trên trình duyệt. Chưa lưu tiến trình của lượt chơi.

### Cấu trúc

`index.html` giữ đường dẫn chơi cũ. Nó tải cùng bộ mã với `games/hai-trinh/index.html`, không có hai bản gameplay riêng.

| Tệp | Trách nhiệm |
| --- | --- |
| `games/hai-trinh/boot.js` | Tải game và báo lỗi khởi động |
| `main.js` | Trạng thái lượt chơi, tính điểm, camera, tích hợp |
| `config.js` | Bản đồ, vị trí xuất hiện, hình bờ đảo và va chạm |
| `world.js`, `ships.js` | Quần đảo, mô hình và hoạt ảnh |
| `ocean.js`, `weather.js` | Mặt nước và môi trường |
| `combat.js`, `controls.js` | Đạn, hiệu ứng, bàn phím/cảm ứng |
| `ui.js`, `style.css`, `minimap.js` | Menu, HUD, hải đồ |
| `audio.js` | Hiệu ứng và tiếng biển |
| `shared/three.js` | Điểm nhập Three.js phiên bản cố định 0.160.1 |

### Phát triển và phát hành

Đây là trang tĩnh dùng ES modules. Không có công đoạn build bắt buộc, backend, tài khoản người chơi hoặc API AI. GitHub Pages tiếp tục dùng **main → /(root)**. `.nojekyll` giữ nguyên các tệp tĩnh khi phát hành.

Nếu cần kiểm tra local và đã có Python: chạy `python -m http.server 8000` ở thư mục repository, mở `http://localhost:8000`. Không mở bằng `file://`, vì ES modules cần HTTP. Không cần cài Node, Docker hoặc máy ảo để chơi hay phát hành.

Three.js hiện được tải từ jsDelivr ở phiên bản cố định. Lần mở đầu tiên cần mạng; bản này chưa phải PWA/offline. Cả đường dẫn gốc và đường dẫn game cần được kiểm tra khi đổi cấu trúc.

### Kiểm tra trước mỗi đợt phát hành

Chỉ chạy phần kiểm tra liên quan đến thay đổi. Với bản đồ/điều khiển/đồ họa mới: kiểm tra khởi động và GLSL trong trình duyệt, điều khiển, bắn/va chạm, pause/resume, về menu/chơi lại, 8 kho báu có thể tiếp cận, chất lượng/thời tiết, bố cục điện thoại. Kiểm tra cú pháp JavaScript không thay thế kiểm tra shader hay FPS thực tế.

Tài nguyên và phụ thuộc: xem [THIRD_PARTY.md](THIRD_PARTY.md). Lịch sử: [CHANGELOG.md](CHANGELOG.md).
