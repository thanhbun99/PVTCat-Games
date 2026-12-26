# PVTCat Games

## Hải Trình — Alpha 0.6.12

Game hải trình 3D bằng tiếng Việt: lái tàu qua quần đảo, thu thập 16 kho báu và chiến đấu với 8 tàu hải tặc. Chế độ **Khám phá** cho phép đi dạo và thu thập kho báu mà không có tàu địch.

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
| C | Đổi góc nhìn |
| R | Đặt lại góc nhìn hiện tại |
| Kéo chuột / vuốt vùng biển | Xoay camera 360° và nghiêng |
| Cuộn chuột / chụm hai ngón / + − | Thu phóng |

Thiết bị cảm ứng có nút tiến/lùi/rẽ và bắn; hỗ trợ giữ nhiều nút cùng lúc. Hải đồ: tàu của bạn màu trắng, kho báu vàng, hải tặc đỏ. Độ bền tàu ban đầu 100%; mỗi đạn địch gây 10 sát thương; mỗi tàu địch chịu 3 phát bắn. Kho báu +100 điểm, đánh chìm tàu +150 điểm. Thu đủ 16 kho báu sẽ hoàn thành chế độ Ra khơi.

### Phiên bản hiện tại

- 0.6.12: bốn góc nhìn chiến thuật, sau tàu, sát mặt biển, trên boong; xoay/thu phóng bằng chuột, cảm ứng hoặc phím. Camera độc lập hướng lái, chuyển mượt giữa góc ngoài, chuyển tức thời vào/ra boong để hạn chế xuyên mô hình. Camera ngoài tránh đảo theo đường bờ xấp xỉ. Không đổi biển, mô hình tàu, chiến đấu hoặc luật chơi.

- 0.6.11: nâng cấp biển ngoài khơi: biên độ sóng tăng khoảng 16–18%, các lớp gợn đa hướng, tương phản đỉnh/hõm sóng, ánh phản chiếu và bọt đỉnh sóng thay đổi theo thời tiết. Sóng ven bờ chuyển động hướng vào bãi. Giữ nguyên shader/hình học vệt tàu và lớp bọt quanh thân, dùng chung trường sóng CPU/GPU. Không thêm texture, lượt render hoặc thư viện.

- 0.6.10: thêm bọt nhạt, mềm ở hai bên đuôi, nối vùng bọt mạn với phần vai vệt chữ V. Giữ nguyên bề rộng vùng tương tác, mặt biển, shader vệt đuôi và hiệu ứng sát thương. Tái sử dụng nhiễu và lưới hiện có.

- 0.6.9: thu hẹp gợn nước và bọt quanh thân, giảm bóng nước loang rộng, sóng mạn ôm sát đường nước và mở nhẹ về phía đuôi. Giữ nguyên vệt chữ V lịch sử, bọt đuôi, mặt biển và hiệu ứng sát thương 0.6.8.

- 0.6.8: hiệu ứng trúng đạn nhiều lớp (chớp, mảnh gỗ, tia lửa và khói mềm), lửa/khói khi tàu hư hỏng, nổ và chìm tàu địch với bọt nước. Bộ đệm hạt hữu hạn, thêm một lô sprite mềm dùng texture 64² tự tạo; không đổi sát thương, đạn, điểm hoặc luật chơi.

- 0.6.7: bọt trắng nhạt bám theo đỉnh gợn nước cong bên mạn, chuyển mềm vào vai vệt chữ V. Độ đậm tối đa của lớp bọt bổ sung quanh mạn là 0,24, phần nối vệt sau là 0,12; giữ nguyên lớp bọt đuôi chính và mặt biển. Không thêm mesh, texture hoặc lượt render.

- 0.6.6: gợn nước dài uốn lượn dọc mạn, tỏa ra ngoài và nối vào vệt chữ V. Mô phỏng gờ sóng bằng sáng/tối, không vẽ thêm vệt trắng; giữ bọt hiện có, dùng cùng mesh/shader và màu biển theo thời tiết. Không thêm draw call hoặc tài nguyên ngoài.

- 0.6.5: bọt ôm mạn theo đường nước của thân, sóng mũi và vùng khuấy ngắn nối đuôi với vệt chữ V. Dùng chung nhiễu và màu bọt, tăng nhẹ độ gợn/biên độ sóng (khoảng 9–12%). Thay lớp tiếp xúc cũ, giữ nguyên shader và hình học vệt chữ V, không thêm lượt dựng hình hoặc tài nguyên ngoài.

- 0.6.4: phủ bọt loang trên toàn vùng sóng chữ V, tăng vùng khuấy nước sát đuôi, giảm đường viền trắng sắc và thêm biến thiên mảng bọt ở nhiều tỷ lệ. Giữ nguyên hình học, tuổi thọ và quỹ đạo; chỉ thêm một lần lấy mẫu texture có sẵn trong shader vệt tàu.

- 0.6.3: vệt chữ V mở rộng theo tốc độ và tuổi bọt, hai nhánh sáng rõ, vùng giữa ít bọt hơn. Làm mềm và thu hẹp đầu từng đoạn ribbon, giữ độ sâu và quỹ đạo thế giới, không thêm lượt dựng hình hoặc tài nguyên ngoài.

- 0.6.2: tăng khả năng nhìn rõ vệt bọt động, lõi sáng gần đuôi và hai nhánh bọt vỡ, tăng bề rộng và độ tương phản, điều chỉnh độ lệch bề mặt theo mật độ lưới biển để hạn chế che khuất. Giữ nguyên quỹ đạo, thời gian tan và số điểm lịch sử.

- 0.6.1: vệt bọt động lưu quỹ đạo thật của tàu, cong khi rẽ, mở rộng và tan trong tối đa 4,1 giây, phản ứng theo tốc độ di chuyển thực. Dải hình học giới hạn 128 điểm/tàu, dùng lại bộ đệm và texture biển, bám cùng trường sóng; không tạo thêm render target. Mức Thấp chỉ có vệt người chơi. Chưa xác nhận hình ảnh GPU thực tế.

- 0.6.0: ánh sáng mưa giông và đêm cân bằng hơn, mây shader nhiều lớp dùng texture tự tạo 128², chuyển màu trời/biển/ánh sáng/sương liên tục, mưa có độ sáng thay đổi theo hạt, chớp xa nhẹ và âm sấm trễ; đèn tàu và nhà tăng phát sáng về đêm. Giữ shader trời cũ ở mức Thấp; không thêm lượt render hậu kỳ, không dùng Bloom thật, không thêm tài nguyên ngoài.

- Biển 0.5.9: bốn thành phần sóng dùng chung GPU/CPU, thân tàu bám độ cao và độ nghiêng sóng, nhiễu xoay đa lớp, bọt ven bờ và vệt tàu mềm hơn. Thấp giữ shader màu biển/vệt tàu cũ làm dự phòng; kiểm tra cả shader vệt tàu khi khởi tạo. Không thêm thư viện, render target hoặc tài nguyên ngoài.

- Đất liền 0.5.8: cọ lá chét, tán cây chi tiết (Cao/Ultra), phân bố cây có khoảng cách, vách đá xếp tầng, nhà thương nhân hai tầng có ban công, nền nhà theo địa hình và đèn bến cảng. Các lô cây chi tiết chỉ được tạo khi chọn Cao/Ultra. Không đổi đường bờ, va chạm hay shader.

- Đất liền 0.5.7: địa hình đa dạng, màu cỏ và đá theo độ dốc, cây tán nhiều lớp, cọ thân cong, đá bất quy tắc, làng mở rộng với nhà mái ngói, cửa chớp, hiên, kho hàng. Chừa khoảng trống quanh công trình, gom cụm instancing theo vùng để hỗ trợ culling; chi tiết cỏ nhỏ không đổ bóng. Giữ nguyên đường bờ, va chạm, tàu và shader.

- Tàu 0.5.6: dáng ba cột buồm (hai cột chính và cột lái), buồm dọc ở đuôi và mũi chuyển động, dải màu cong theo thân, cabin đuôi dạng gallery, trang trí và dây chằng đồng bộ. Giảm tần suất cập nhật vải buồm tàu địch ở xa. Giữ va chạm, tốc độ, shader và bản đồ.

- Tàu 0.5.5: thân tàu cong mịn, boong khớp thân, đóng kín mũi/đuôi, cabin và cửa sổ chi tiết, lan can, bậc thang, tời, neo, trang trí, dây chằng, buồm và cờ mịn hơn; texture gỗ/vải 256² tự tạo. Hai mẫu tàu vẫn gộp hình học theo vật liệu, không tải tài nguyên ngoài hoặc đổi va chạm.

- Vùng chơi 224 × 224 (trước 124 × 124), 20 đảo, 16 kho báu, 8 hải tặc; giữ cụm đảo trung tâm, mở rộng vùng ngoài. Hải đồ tự co giãn, cận cảnh 3×, bóng đổ và mây đi theo tàu. Shader giữ nguyên 0.5.0.

- **Ultra — Siêu cao**: giữ nguyên Three.js/WebGL, tùy chọn tăng lưới biển 256² tập trung ở vùng chơi, shader biển và bầu trời nguyên bản 0.5.0, bóng 4096 (giới hạn GPU), địa hình mịn và cụm cây bổ sung, normal map gỗ/vải. Giới hạn 6,5 triệu pixel cho Ultra; không tải asset bên ngoài. Các tài nguyên Ultra được tạo khi chọn, mức Thấp/Cân bằng/Cao vẫn dùng cấu hình cũ. Không đổi luật điều khiển, sát thương hoặc va chạm.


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

Chỉ chạy phần kiểm tra liên quan đến thay đổi. Với bản đồ/điều khiển/đồ họa mới: kiểm tra khởi động và GLSL trong trình duyệt, điều khiển, bắn/va chạm, pause/resume, về menu/chơi lại, 16 kho báu có thể tiếp cận, chất lượng/thời tiết, bố cục điện thoại. Kiểm tra cú pháp JavaScript không thay thế kiểm tra shader hay FPS thực tế.

Tài nguyên và phụ thuộc: xem [THIRD_PARTY.md](THIRD_PARTY.md). Lịch sử: [CHANGELOG.md](CHANGELOG.md).
