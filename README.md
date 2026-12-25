# PVTCat Games

## So sánh engine 1.0

- [Mở PlayCanvas / Three.js](https://thanhbun99.github.io/PVTCat-Games/labs/engine-benchmark/). Cảnh GLB chung, độ phân giải cố định, đo mở cảnh/FPS/P95 và lưu kết quả đối chiếu trong trình duyệt. Giữ nguyên Hải Trình và các cảnh WebGPU cũ.


## Phòng thử đồ họa 0.8.1 — Khởi động nhanh

- Mặc định dùng vật liệu tại chỗ, không đợi 6 ảnh PBR qua mạng. Chọn ảnh chụp sau khi mở cảnh, đổi vật liệu tại chỗ không tải lại trang.
- Dựng khung đầu tiên trước khi tạo PMREM; bỏ lượt compileAsync tách riêng. Mức Thấp không tạo PMREM, Cân bằng 64 px, Cao 128 px. Ánh sáng bổ sung sau khi cảnh đã hiển thị.
- Tối ưu tính nhiễu và khoảng cách bờ mà không đổi độ phân giải texture, hình học hoặc chất lượng sóng. Hiển thị thời gian mở cảnh (ước tính đến hai requestAnimationFrame sau lần render đầu) và khởi tạo GPU.
- Đo FPS chỉ khi vật liệu và ánh sáng đã ổn định; giữ nguyên game chính 0.5.0. Chưa xác nhận thời gian khởi động trên GPU thật.

## Lịch sử 0.8.0

- Biển Gió Nam 0.8.0 (bản lưu Git): giảm cường độ ánh sáng môi trường, cân bằng phơi sáng, nhiễu đa lớp thay họa tiết sin lặp, giảm phản chiếu và mờ chi tiết xa, cải thiện màu thực vật, địa hình và camera.
- Vật liệu ảnh chụp CC0 1K: [Wood Planks](https://polyhaven.com/a/wood_planks) (Amal Kumar), [Rock 01](https://polyhaven.com/a/rock_01) (Rob Tuytel). Tải trực tiếp 3 map mỗi bộ từ máy chủ Poly Haven, không gọi API; có giới hạn chờ 8 giây và vật liệu dự phòng. Chọn “Tạo bằng mã” để không tải ảnh ngoài. Chưa tự lưu tài nguyên vào repo; chưa kiểm thử CORS và GPU thực tế. Mô hình tàu vẫn là hình học tự tạo; chưa có GLB chân thực.
- Giữ WebGPU/TSL r188, WebGL2 đối chiếu, 3 mức sóng/đồ họa và benchmark. Bản 0.5.0, 0.6.0 giữ nguyên. 0.7.0 giữ tại commit 8bb498503f198f6116bb5a87a1668fde2a7d38cc.

### Lịch sử 0.7.0

- Biển Gió Nam 0.7.0 (bản lưu Git): sóng Gerstner 4 thành phần trên GPU, thân tàu bám sóng xấp xỉ, bọt ven bờ và đỉnh sóng, phản chiếu phẳng, vật liệu PBR tạo bằng mã (màu, normal, roughness), địa hình và thực vật cải tiến.
- 3 mức sóng, 3 mức đồ họa, đo 10 giây và so sánh WebGPU/WebGL2. 0.6.0 vẫn có đường dẫn riêng. Chưa tích hợp gameplay hoặc mô hình GLB thật, chưa kiểm thử shader/FPS trên GPU thực.
- Không thêm thư viện hay tài nguyên ngoại vi ngoài Three.js r188; tất cả texture mới được tạo tại chỗ.

## Phòng thử đồ họa 0.6.0

- [Mở cảnh thử WebGPU / TSL](https://thanhbun99.github.io/PVTCat-Games/labs/cinematic-ocean/): Three.js r188, WaterMesh phản chiếu phẳng, SkyMesh khí quyển và mây, vật liệu PBR, góc nhìn tự do và đo FPS 10 giây.
- Cảnh thử độc lập, không sửa gameplay hay thư viện Three.js của Hải Trình 0.5.0. Chọn WebGL2 để đối chiếu cùng cảnh. Chưa xác nhận shader, GPU hoặc FPS thực tế trên máy người dùng.
- Mô hình tàu là bản snapshot tạm từ mã hiện tại, cảnh vật tạo bằng mã; không tải asset bên ngoài. Chưa có mô phỏng sóng hình học hoặc đồ họa photorealistic hoàn chỉnh. Không cần build hoặc backend.
- Three.js r188 và các addon được tải từ CDN, giấy phép MIT: https://github.com/mrdoob/three.js/blob/r188/LICENSE .

## Hải Trình — Alpha 0.5.0

Game hải trình 3D bằng tiếng Việt: lái tàu qua quần đảo, thu thập 8 kho báu và chiến đấu với 4 tàu hải tặc. Chế độ **Khám phá** cho phép đi dạo và thu thập kho báu mà không có tàu địch.

**Chơi:** https://thanhbun99.github.io/PVTCat-Games/

Đường dẫn riêng của game: https://thanhbun99.github.io/PVTCat-Games/games/hai-trinh/

### Điều khiển

| Phím | Thao tác |
| --- | --- |
| W / ↑ | Tiến |
| S / ↓ | Lùi |
| A / ←, D / → | Rẽ trái, phải theo hướng mũi tàu |
| Phím cách | Bắn đại bác phía trước |
| Esc | Tạm dừng / tiếp tục |
| M | Phóng to / thu nhỏ hải đồ |

Thiết bị cảm ứng có nút tiến/lùi/rẽ và bắn; hỗ trợ giữ nhiều nút cùng lúc. Hải đồ: tàu của bạn màu trắng, kho báu vàng, hải tặc đỏ. Độ bền tàu ban đầu 100%; mỗi đạn địch gây 10 sát thương; mỗi tàu địch chịu 3 phát bắn. Kho báu +100 điểm, đánh chìm tàu +150 điểm. Thu đủ 8 kho báu sẽ hoàn thành chế độ Ra khơi.

### Phiên bản hiện tại

- Hải đồ lớn hơn, có hai mức nhìn Toàn vùng / Cận cảnh và nút phóng to độc lập. Ký hiệu rõ hơn, bản đồ 640 px, giới hạn theo kích thước màn hình.
- Biển có bản đồ chi tiết tuần hoàn, gợn nhỏ, bãi đá ngầm mô phỏng, bọt và bóng tiếp xúc tàu; mức Thấp tắt bóng tiếp xúc.
- Tàu có buồm tam giác, đèn đuôi, chi tiết lan can; đảo có đường theo địa hình, cây cỏ, nhà và đảo nền ngoài vùng chơi.

- Mặt biển có sóng nhỏ đa hướng, phản sáng tập trung, bọt ven bờ và vệt nước tàu địch.
- Địa hình có chi tiết bề mặt, cây cọ cong, đá, nhà và hàng hóa ở bến cảng; buồm có nếp vải và thân tàu thêm chi tiết.
- Ngăn tàu sống chồng lấn khi di chuyển; chuẩn hóa tiếng Việt và font hiển thị.

- Biển có độ cao sóng, ánh sáng phản quang mô phỏng, nước nông và bọt ven bờ; vệt nước tàu giữ trên mặt biển.
- Đảo có làng ven biển, cầu cảng, cây, hải đăng, cối xay gió và thác nước.
- Tàu có thân gỗ, boong, dây buồm, cửa sổ, đại bác; buồm và cờ chuyển động.
- Chọn Bình minh / Trời nắng / Hoàng hôn / Ban đêm / Mưa giông. Mưa giông có mưa và chớp nhẹ, không đổi độ khó.
- Bản đồ nhỏ, hướng la bàn, hiệu ứng bắn/trúng đạn/nước bắn và tàu chìm.
- Âm thanh môi trường và hiệu ứng được tạo trong trình duyệt. Mặc định tắt; chỉ khởi động sau thao tác người dùng.
- Ba mức đồ họa: Thấp / Cân bằng / Cao. Cân bằng là mặc định. FPS hiển thị trên màn hình đủ rộng; tốc độ thực tế phụ thuộc thiết bị.
- Tạm dừng khi đổi tab hoặc mất focus; chế độ tạm dừng có cài đặt hình ảnh/âm thanh.
- Lưu tùy chọn đồ họa, khung cảnh và âm thanh trên trình duyệt. Chưa lưu tiến trình của lượt chơi.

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
