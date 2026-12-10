import type { IconName } from '../../components/Icons';
import { listAssets } from '../../assets/registry';

/** Ảnh minh hoạ dùng chung đã đăng ký sẵn trong public/reference */
export const photo = (name: string) => listAssets().find((a) => a.sourceUrl.includes(`/demo/shared/${name}.webp`))?.localUrl || '';

export const HIGHLIGHTS: { icon: IconName; tone: string; title: string; text: (count: number) => string }[] = [
  { icon: 'diamond', tone: 'rose', title: 'Mẫu nào cũng có nét riêng', text: (n) => `${n} mẫu theo ba phong cách: truyền thống, hoa lãng mạn và hiện đại. Xem thử trên khung điện thoại, máy tính bảng hay laptop rồi mới chọn.` },
  { icon: 'heart', tone: 'peach', title: 'Mở thiệp là thấy ngày vui', text: () => 'Cổng cưới, phong bì niêm sáp, nhạc nền, cánh hoa bay khi cuộn. Người nhận bấm vào link là bước ngay vào không khí đám cưới.' },
  { icon: 'pencil', tone: 'mint', title: 'Sửa tới đâu, thấy tới đó', text: () => 'Khung xem trước nằm ngay cạnh ô nhập và thiệp tự lưu. Gửi link rồi mà đổi giờ đãi tiệc thì cứ sửa, link vẫn giữ nguyên.' },
  { icon: 'inbox', tone: 'gold', title: 'Việc cưới gom một chỗ', text: () => 'Ai đến, ai bận, lời chúc, danh sách khách và ảnh chụp tại tiệc đều nằm trong trang quản lý của từng thiệp.' },
];

export const FEATURES: [IconName, string, string][] = [
  ['envelope', 'Hiệu ứng mở thiệp', 'Phong bì niêm sáp, cửa đôi, khăn voan, rèm nhung, máy ảnh chớp đèn, cuộn phim…'],
  ['music', 'Nhạc nền', 'Có sẵn vài bản nhạc cổ điển, hoặc tải bài của riêng bạn lên.'],
  ['pin', 'Bản đồ & lịch', 'Nút chỉ đường Google Maps và thêm ngày cưới vào lịch điện thoại.'],
  ['userCheck', 'Xác nhận tham dự', 'Khách báo đến hay bận, đi mấy người. Bạn xem thống kê theo nhà trai, nhà gái.'],
  ['message', 'Sổ lời chúc', 'Khách gửi lời chúc ngay trên thiệp, bạn duyệt, ghim hoặc ẩn.'],
  ['link', 'Link tên từng khách', 'Dán danh sách từ Excel, mỗi khách có link riêng hiện đúng tên mình.'],
  ['moon', 'Âm lịch tự động', 'Tự đổi ngày dương sang ngày âm kèm can chi.'],
  ['film', 'Trình chiếu ảnh', '28 bố cục, nhiều kiểu chuyển cảnh, có nhạc, xuất video MP4 tới 4K.'],
  ['screen', 'Màn hình LED', 'Phông nền chuyển động có tên hai bạn để chiếu lên màn LED, TV hay máy chiếu.'],
  ['camera', 'Khách gửi ảnh qua QR', 'In thẻ QR đặt bàn, khách quét để gửi ảnh, ảnh hiện lên tường ảnh tại tiệc.'],
  ['gift', 'Gói lưu niệm', 'Tải file .zip gồm trang kỷ niệm, toàn bộ ảnh, lời chúc và danh sách khách.'],
  ['type', 'Font & màu riêng', 'Nhóm mẫu cơ bản cho đổi font, màu nhấn và dùng font bạn tải lên.'],
];

export const FAQ: [string, string][] = [
  ['Mình không rành thiết kế, có tự làm được không?', 'Được. Bạn chọn một mẫu rồi điền vào các ô trong trình soạn. Khung xem trước bên cạnh đổi theo ngay, và mọi thay đổi được lưu tự động.'],
  ['Gửi thiệp đi rồi còn sửa được không?', 'Được. Bạn cứ sửa trong trình soạn, khách mở lại đúng link cũ là thấy nội dung mới. Riêng khi bạn đổi đường link của thiệp thì link cũ không còn dùng được, nhớ gửi lại link mới.'],
  ['Làm sao để khách ở xa mở được link?', 'Khi web chỉ đang chạy trên máy bạn (localhost) thì chỉ máy đó mở được. Muốn gửi cho khách, bạn cần đưa web lên mạng theo hướng dẫn trong file README, và nên đặt mã quản lý ADMIN_KEY để người khác không vào được trang soạn.'],
  ['Mỗi khách có thấy tên mình trên thiệp không?', 'Có. Trong trang “Khách & lời chúc”, mở mục Khách mời rồi dán danh sách tên (chép thẳng từ Excel hay Google Sheets cũng được). Mỗi người sẽ có một link riêng, mở ra là thấy tên mình.'],
  ['Tiền mừng qua QR có đi qua web này không?', 'Không. Thiệp chỉ hiển thị số tài khoản và ảnh QR do bạn tự nhập, tự tải lên. Khách chuyển khoản bằng ứng dụng ngân hàng của họ, tiền vào thẳng tài khoản của bạn; web không thu hộ và không biết ai đã chuyển.'],
  ['Khách gửi ảnh chụp trong tiệc bằng cách nào?', 'Trong trang quản lý, mục “Ảnh khách gửi”, bạn in thẻ QR để đặt lên bàn. Khách quét mã là gửi ảnh được, không cần cài ứng dụng. Nếu muốn xem trước, bật chế độ duyệt ảnh rồi mới cho hiện lên tường ảnh.'],
  ['Dữ liệu lưu ở đâu, sao lưu thế nào?', 'Tất cả nằm trong thư mục data trên máy đang chạy web, gồm thông tin thiệp cùng ảnh và nhạc bạn tải lên. Chép thư mục đó sang nơi khác là sao lưu xong. Sau đám cưới, bạn còn tải được gói lưu niệm .zip để cất giữ.'],
];

export const STEPS: { title: string; text: string; note: (count: number) => string }[] = [
  { title: 'Chọn mẫu ưng ý', text: 'Lướt thư viện và xem thử từng mẫu. Sau này có đổi mẫu thì nội dung đã điền vẫn còn nguyên.', note: (n) => `${n} mẫu để chọn` },
  { title: 'Điền thông tin', text: 'Tên hai bạn, gia đình hai bên, ngày giờ và địa điểm đãi tiệc. Ngày âm lịch được tính sẵn.', note: () => 'Tự lưu khi gõ' },
  { title: 'Thêm ảnh và nhạc', text: 'Tải ảnh cưới lên, sắp xếp album, chọn một bản nhạc có sẵn hoặc bài hát của hai bạn.', note: () => 'Ảnh do bạn tự giữ' },
  { title: 'Bật xác nhận tham dự và mừng cưới', text: 'Khách báo có đến hay không ngay trên thiệp. Nếu muốn, thêm số tài khoản và ảnh QR để người ở xa gửi quà.', note: () => 'Bật tắt từng mục tuỳ ý' },
  { title: 'Gửi link cho khách', text: 'Gửi link chung, link riêng mỗi bên hoặc link ghi tên từng người qua Zalo, Messenger. Có cả mã QR để in.', note: () => 'Khách không cần đăng nhập' },
];
