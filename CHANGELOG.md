# Changelog — Hải Trình

## Alpha 0.7.0 — Thế giới sống

- Địa hình nội đảo đa dạng, thực vật theo cụm, ba dòng thác có chân thác động; cảng có thêm vật dụng và thuyền neo, di tích ở đảo phù hợp.
- Chi tiết pháo/boong, rách buồm theo độ bền và đạn dễ nhìn hơn; hải tặc tuần tra ngoài vùng truy đuổi.
- Bảy cảng sửa tàu một lần mỗi chuyến, tối đa 35 độ bền; ký hiệu cảng trên hải đồ.
- Giữ nguyên camera, mặt biển, đường bờ, điểm, vị trí kho báu và sát thương; không thêm thư viện hoặc tài nguyên ngoài.

## Alpha 0.6.11 — Sóng biển nhiều lớp

- Tăng biên độ sóng vừa phải; đỉnh và hõm có chiều sâu, gợn đa hướng biến thiên theo thời tiết.
- Bọt ngoài khơi chỉ xuất hiện ở cụm đỉnh sóng, sóng bờ hướng vào bãi. Giảm chi tiết tần số cao theo khoảng cách lấy mẫu.
- Giữ nguyên shader Thấp, vệt đuôi và vùng bọt quanh tàu; không thêm tài nguyên hay lượt dựng hình.

## Alpha 0.6.10 — Nối bọt mạn và đuôi tàu

- Bổ sung bọt chuyển tiếp nhẹ ở hai góc đuôi, mở dần vào vai vệt chữ V và tan mềm theo khoảng cách/tốc độ.
- Không mở rộng vùng sóng quanh thân, không đổi mặt biển hoặc vệt chữ V, không thêm mesh, texture hay lượt render.

## Alpha 0.6.9 — Sóng ôm sát mạn tàu

- Thu hẹp vùng tiếp xúc ngang từ 7,7 xuống 4,9 đơn vị; gờ sóng mạn tập trung trong khoảng 0,91–1,25 đơn vị ngoài đường nước, thu hẹp bọt mũi/mạn và bóng nước.
- Giảm độ loang ngang, giữ gợn cong và bọt nhạt, nối vào vệt chữ V hiện có.
- Không đổi shader vệt đuôi, mặt biển, chuyển động tàu hoặc sát thương.

## Alpha 0.6.8 — Hiệu ứng sát thương

- Chớp trúng đạn, mảnh gỗ, tia lửa, khói mềm và nổ nhiều lớp; khói/lửa theo độ bền.
- Tàu địch nghiêng và chìm dần, phát bọt nước; giữ thời gian chìm và luật sát thương.
- Một lô sprite mềm dùng texture tự tạo; giới hạn theo mức chất lượng, kiểm tra shader lúc khởi động.

## Alpha 0.6.7 — Bọt trắng nhẹ trên gờ sóng

- Bọt nhạt đi theo cùng pha gợn sóng bên mạn, loang theo nhiễu và giảm theo tốc độ, khoảng cách và mép nước.
- Nối tiếp nhẹ vào vai vệt chữ V, không đổi bọt đuôi chính, hình học hoặc trường sóng.
- Tận dụng shader và texture có sẵn; không thêm draw call.

## Alpha 0.6.6 — Gợn sóng tương tác với thân tàu

- Gờ sóng cong dọc mạn và lan về phía sau, có vùng sáng và tối mềm, nhiễu theo nước.
- Gợn trong vệt chữ V dùng quỹ đạo lịch sử; giữ lớp bọt hiện tại, giảm dần theo tốc độ, tuổi và khoảng cách.
- Mở vùng tiếp xúc, không thêm mesh/lượt render; đây là hiệu ứng shading, không phải mô phỏng thủy động lực học.

## Alpha 0.6.5 — Hòa quyện tàu và mặt biển

- Bọt mạn, sóng mũi và bọt đuôi phụ thuộc tốc độ thực; vùng chuyển tiếp chồng mềm lên vệt chữ V.
- Dùng chung nhiễu, màu và trường sóng với vệt tàu; tăng nhẹ gợn nước, giữ mật độ bọt nền.
- Thay lớp tiếp xúc cũ, giữ hình dạng/tuổi thọ vệt chữ V và gameplay; không thêm lượt render.

## Alpha 0.6.4 — Bọt sóng chữ V tự nhiên

- Bọt loang phủ bên trong chữ V, vùng nước khuấy mạnh gần đuôi, hai nhánh ngoài rộng và đứt nối tự nhiên.
- Mép mềm, tan dần theo tuổi; giữ nguyên hình học, góc mở, lịch sử quỹ đạo và thời gian sống.
- Tái sử dụng texture hiện có, không thêm mesh, thư viện hoặc lượt dựng hình.

## Alpha 0.6.3 — Vệt sóng chữ V

- Tăng góc mở theo tốc độ và tuổi bọt, tập trung độ sáng ở hai nhánh, giảm bọt giữa.
- Mặt nạ khoảng cách đến đầu/cuối từng đoạn và thu hẹp đầu vệt; tránh cạnh cắt chữ nhật khi rẽ, dừng hoặc đảo hướng.
- Giữ giới hạn 128 điểm/tàu, 4,1 giây, không đổi mặt biển hoặc gameplay.

## Alpha 0.6.2 — Vệt bọt rõ hơn

- Tăng độ sáng, độ đậm và bề rộng gần đuôi, duy trì hai nhánh bọt phân tán và tuổi thọ 4,1 giây.
- Tăng mẫu ngang từ 5 lên 7, bù sai khác độ cao giữa dải bọt và lưới biển theo mức chất lượng; giữ kiểm tra chiều sâu.
- Không đổi shader màu biển, gameplay hoặc tài nguyên bên ngoài.

## Alpha 0.6.1 — Dynamic Ship Wake

- Thay mặt phẳng vệt tàu cố định bằng ribbon lưu lịch sử vị trí, tốc độ và tuổi bọt; vệt cũ không xoay theo tàu, tan dần khi dừng.
- Vệt bọt mở rộng, nhiễu theo tọa độ thế giới, bám sóng, mờ sát bờ; giới hạn bộ đệm, xóa khi bắt đầu lại. Giữ nguyên mặt biển, tàu và gameplay.

## Alpha 0.6.0 — Cinematic Lighting & Weather

- Cân bằng ánh sáng mưa giông/ban đêm, mây shader nhiều lớp, sương đồng bộ biển, chuyển thời tiết mượt, mưa phân lớp.
- Chớp xa nhẹ có âm sấm trễ; tắt flash theo prefers-reduced-motion. Đèn tàu/cửa sổ sáng theo thời tiết. Giữ shader trời cũ ở mức Thấp, không thêm hậu kỳ nặng.
- Giữ bản đồ, tàu, luật chơi và trường sóng 0.5.9.

## Alpha 0.5.9 — Mặt biển và chuyển động tàu

- Bốn thành phần sóng dùng chung CPU/GPU, thân tàu bám độ cao và độ nghiêng sóng; không đổi va chạm.
- Nhiễu nhiều lớp, bọt bờ, vệt tàu cải tiến; giữ shader màu cũ ở mức Thấp và kiểm tra shader vệt tàu khi khởi động.
- Không thêm thư viện hoặc lượt render phản chiếu.

## Alpha 0.5.8 — Rừng và kiến trúc ven biển

- Cọ lá chét, tán cây nhiều chi tiết ở Cao/Ultra; phân bố cây có khoảng cách. Vách đá xếp tầng và cây bám đá.
- Nhà hai tầng, mặt tiền đa dạng, móng bám dốc, đèn bến cảng.
- Giữ bản đồ và gameplay; dùng lại hình học, vật liệu, instancing và shader hiện có.

## Alpha 0.5.7 — Đất liền và làng ven biển

- Đồi, sườn núi, màu đất đá, cây cọ và tán lá cải tiến. Nhà mái ngói, hiên, cửa chớp, kho hàng ở đảo đủ diện tích.
- Bố trí công trình có kiểm tra khoảng cách; gom instance theo vùng, bỏ bóng đổ chi tiết nhỏ. Không đổi đường bờ, tàu hoặc shader.

## Alpha 0.5.6 — Tàu buồm ba cột

- Hai cột buồm vuông chính và một cột buồm lái; thêm buồm dọc động, đồng bộ dây chằng và cờ.
- Dải màu và viền cong theo thân, cabin đuôi dạng gallery, chỉnh UV boong; giảm cập nhật buồm tàu ở xa.
- Giữ nguyên gameplay, bản đồ, shader và engine.

## Alpha 0.5.5 — Nâng cấp tàu

- Thân và boong cong mịn, bổ sung chi tiết thân, cabin, boong, neo, dây chằng và cột buồm; texture gỗ/vải 256².
- Buồm và cờ mịn hơn, hiệu ứng gió nhiều lớp. Giữ kích thước, gameplay, va chạm và shader biển.

## Alpha 0.5.4 — Quần đảo mở rộng

- Vùng chơi 224 × 224, 20 đảo, 16 kho báu, 8 hải tặc. Giữ cụm trung tâm.
- Hải đồ tự tính tỉ lệ, cận cảnh 3×; mở rộng texture khoảng cách bờ và lưới biển, bóng đổ đi theo tàu.
- Giữ shader 0.5.0, Ultra và luật chơi.

## Alpha 0.5.3 — Khôi phục shader ổn định

- Khôi phục nguyên văn shader mặt biển và bầu trời của 0.5.0, bỏ shader Ultra mới sau phản hồi không thể mở game.
- Ultra vẫn có lưới 256², địa hình/chi tiết thực vật, normal map tàu và bóng đổ nâng cao; mở lại trang không tự bật Ultra, có thể chọn thủ công.
- Kiểm tra dựng hình và thử mức Thấp khi lỗi, hiển thị thông báo kỹ thuật cụ thể ngay trên màn hình.
- Chưa xác nhận bằng trình duyệt/GPU thực tế.

## Alpha 0.5.2 — Sửa lỗi khởi động Ultra

- Đổi tên biến GLSL `patch` (từ khóa dành riêng); tách phần shader Ultra bằng macro để không biên dịch khi dùng mức cũ.
- Thử giảm chất lượng nếu shader Ultra lỗi; bổ sung nút mở mức Thấp và chi tiết lỗi kỹ thuật.
- Không thay đổi gameplay.

## Alpha 0.5.1 — Ultra

- Mức đồ họa Ultra tùy chọn; nâng chất lượng mặt biển, mây, địa hình, vật liệu tàu và bóng đổ trên engine cũ.
- Tài nguyên Ultra được tạo khi bật, không thêm CDN hoặc engine. Giữ nguyên gameplay 0.5.0.


## 0.5.0 — 2026-12-25

- Mở rộng hải đồ và thêm Toàn vùng / Cận cảnh; nâng độ phân giải, ký hiệu và thước tỷ lệ.
- Nâng shader mặt biển bằng bản đồ chi tiết tuần hoàn, ánh sáng, bọt, đá ngầm mô phỏng và bóng tiếp xúc tàu.
- Thêm buồm tam giác, đèn, chi tiết lan can; tăng chi tiết cảnh vật, đường ven đồi, làng và đảo nền.
- Giữ bản đồ gameplay, nhiệm vụ, va chạm, ba mức đồ họa và tiếng Việt.

## 0.4.0 — 2026-12-25

- Nâng cấp shader nước: sóng nhỏ đa hướng, ánh phản chiếu tập trung, bọt ven bờ và vệt nước tàu địch; hiệu ứng chi tiết giảm theo mức đồ họa.
- Cải thiện địa hình, chi tiết bề mặt, cây cọ, đá, nhà, hàng hóa ở cảng và chất liệu buồm/thân tàu.
- Cải thiện tia lửa và khói khi chiến đấu trong giới hạn bộ cấp phát hiệu ứng hiện có.
- Ngăn chồng lấn tàu sống khi di chuyển và hướng tìm đường của hải tặc.
- Chuẩn hóa nội dung tiếng Việt, chữ có dấu, nhãn khung cảnh, cài đặt và hướng dẫn.
- Giữ nhiệm vụ 8 kho báu, 4 tàu địch, hai chế độ chơi và triển khai trang tĩnh.

## 0.3.0 — 2026-12-25

- Tách HTML một tệp thành các ES modules, giữ cả URL cũ và đường dẫn game riêng.
- Biển có sóng hình học, nước nông, ánh sáng và bọt tự nhiên hơn; sửa vệt nước không còn nghiêng theo thân tàu.
- Nâng cấp đảo, làng chài, cảng, hải đăng, cối xay gió, thác nước, cây và tàu.
- Thêm 5 lựa chọn bầu trời, mưa giông và chớp nhẹ.
- Thêm hải đồ, la bàn, thông báo nhận điểm, hiệu ứng chiến đấu và tàu chìm.
- Giữ số lượng kho báu, tàu địch, điểm thưởng và hai chế độ chơi.
- Dùng nguồn hiệu ứng hữu hạn, ghép hình/instancing để hạn chế đối tượng và draw call.
- Đạn kiểm tra cả đoạn di chuyển, chặn bởi địa hình trước mục tiêu.
- Vùng va chạm theo hình bờ đảo, bao gồm cầu cảng; sửa trượt dọc bờ và vùng thân tàu.
- Sửa kẹt phím, nhiều phím cùng chức năng, đa điểm chạm, Space trên nút và lặp Escape.
- Thêm tiếng biển và hiệu ứng gốc, lưu cài đặt, khởi động âm thanh sau thao tác.
- Giao diện hàng hải mới, cài đặt trong pause, trạng thái HUD rõ ràng và thông báo lỗi tải.
- Sửa nhãn/nút phóng to hải đồ bị lệch trạng thái sau tạm dừng hoặc bắt đầu lượt mới.
- Tính sẵn khoảng cách bờ đảo vào một bản đồ dữ liệu 512×512 để giảm phép tính trên từng điểm ảnh mặt biển; dữ liệu giữ lại 1 MiB, tạo một lần khi mở game.

## 0.2.0

Nâng cấp biển ven bờ, thân tàu và đảo; thêm chất lượng đồ họa, FPS, hiệu ứng âm thanh; sửa HUD xuất hiện sau menu.

## 0.1.0

Nguyên mẫu đầu tiên: quần đảo, 8 kho báu, 4 tàu địch, bắn, điểm/máu, chế độ đi dạo và điều khiển cảm ứng.
