/**
 * Hướng dẫn sử dụng: một nguồn nội dung cho cả trang "Hướng dẫn" (src/ui/guide.ts) và gợi ý tại chỗ
 * ở đầu từng mục (src/ui/screens/page.ts). Sửa ở đây là cả hai nơi cùng đổi.
 * Quy ước (tests/guide.test.mjs kiểm): mỗi mục của tab Luyện tập, Đi tour, Sổ tay, Nhiệm vụ có một bài hướng dẫn
 * trùng id; `target` trỏ tới tab và mục có thật; câu `short` dưới 140 ký tự.
 * Khi thêm hoặc đổi luật chấm của một tính năng, cập nhật bài tương ứng ở đây.
 */

export type GuideTab = 'home' | 'train' | 'listen' | 'notebook' | 'quests';

export interface GuideEntry {
  id: string;
  group: 'start' | 'stage' | 'train' | 'listen' | 'more';
  title: string;
  /** Một câu: hiện ở gợi ý tại chỗ và dưới tiêu đề trong trang Hướng dẫn */
  short: string;
  /** Dùng để làm gì */
  what: string;
  /** Cách làm, theo thứ tự */
  steps: string[];
  /** Máy chấm thế nào */
  scoring?: string[];
  tips?: string[];
  /** Nút "Thử ngay" mở đúng chỗ này */
  target?: { tab: GuideTab; section?: string };
  /** Từ khoá tìm kiếm thêm (không dấu cũng được) */
  keys?: string;
}

export const GUIDE_GROUPS: { id: GuideEntry['group']; label: string }[] = [
  { id: 'start', label: 'Bắt đầu' },
  { id: 'stage', label: 'Sân khấu' },
  { id: 'train', label: 'Luyện tập' },
  { id: 'listen', label: 'Đi tour du lịch' },
  { id: 'more', label: 'Sổ tay và Nhiệm vụ' },
];

export const GUIDE: GuideEntry[] = [
  /* ---------- Bắt đầu ---------- */
  {
    id: 'start',
    group: 'start',
    title: 'Bắt đầu trong 10 phút',
    short: 'Game luyện nói tiếng Anh qua công việc của MC: dẫn sự kiện, xử lý tình huống, làm việc với khách.',
    what: 'MC Life là nơi bạn tập nói tiếng Anh bằng chính công việc của MC. Mỗi bài là một sự kiện thật: tiệc cưới, ra mắt sản phẩm, hội nghị, họp báo. Bạn nghe nhân vật nói, rồi tự nói câu của MC; máy nghe và chấm sao.',
    steps: [
      'Ở tab Sân khấu, chọn một poster sự kiện, rồi bấm "Tập" ở một bài trong danh sách bên dưới.',
      'Cho phép trình duyệt dùng micro khi được hỏi.',
      'Nghe nhân vật nói, bấm nút mic, nói câu của bạn, rồi bấm dừng. Máy chấm từ 0 đến 3 sao.',
      'Gặp từ lạ thì chạm vào từ đó để xem nghĩa và ghi vào sổ.',
      'Tập xong một lần thì nút "Diễn" của bài đó mở ra: diễn thật mới tính danh tiếng.',
      'Mỗi ngày mở tab Luyện tập, mục Khởi động để ôn các cụm đã học, và tab Sổ tay để ôn từ đến hạn.',
    ],
    tips: [
      'Một buổi học cân bằng: Khởi động, một bài Sân khấu (Tập rồi Diễn), một cuộc Trò chuyện, một bài Nói dài.',
      'Mọi chữ tiếng Anh trên màn hình đều chạm được để nghe và ghi chú.',
    ],
    target: { tab: 'home' },
    keys: 'bat dau huong dan nguoi moi lam quen',
  },
  {
    id: 'mic',
    group: 'start',
    title: 'Micro, nói và gõ',
    short: 'Bấm nút đỏ "NÓI" để nói, bấm lại để dừng. Không dùng được mic thì bấm "Thêm" rồi "Gõ thay mic".',
    what: 'Game dùng tính năng nhận giọng nói của trình duyệt để nghe bạn. Máy chuyển lời bạn thành chữ, rồi so với câu cần nói hoặc các ý cần có.',
    steps: [
      'Lần đầu bấm mic, trình duyệt sẽ hỏi quyền dùng micro: chọn Cho phép.',
      'Nói rõ, tốc độ vừa phải, ở nơi yên tĩnh. Đeo tai nghe có mic giúp máy nghe chính xác hơn.',
      'Nói xong thì bấm dừng, hoặc ngừng nói một chút để máy tự dừng (trừ mục Nói dài: phải bấm dừng).',
      'Máy hiện dòng "Máy nghe được" để bạn biết máy đã nghe ra những gì.',
      'Mic không dùng được, hoặc đang ở nơi không tiện nói: bấm nút "Thêm" (ba chấm) rồi "Gõ thay mic" để gõ câu trả lời. Gõ thì không đo được tốc độ và phát âm.',
    ],
    tips: [
      'Trên iPhone, hãy dùng Safari. Nếu mic không phản hồi, tải lại trang rồi thử lại.',
      'Máy hay nghe nhầm tên riêng. Nếu chỉ sai tên riêng, đừng lo: phần chấm thường bỏ qua tên.',
      'Máy nghe đôi khi tự "sửa" câu cho đúng, hoặc làm rơi từ nhỏ như "the" khi bạn nói nhanh. Vì vậy máy có thể bỏ sót lỗi ngữ pháp, hoặc báo nhầm thiếu từ. Xem dòng "Máy nghe được" để biết máy đã nghe gì.',
      '"Gonna", "wanna" không bị trừ sao, chỉ có ghi chú văn phong: trên sân khấu trang trọng nên nói "going to", "want to".',
    ],
    keys: 'micro mic quyen safari iphone go ban phim nhan giong',
  },
  {
    id: 'wordpick',
    group: 'start',
    title: 'Chạm từ để ghi chú',
    short: 'Chạm một từ để xem phiên âm, nghĩa và nghe. Nhấn giữ rồi kéo để chọn cả cụm.',
    what: 'Từ nào bạn thấy lạ hoặc khó đọc, ghi ngay vào sổ để ôn sau, kèm câu gốc và giọng nhân vật đã nói câu đó.',
    steps: [
      'Chạm một từ trong câu nhân vật, thẻ nhắc lời, câu mẫu hoặc Sổ tay: thẻ từ hiện lên với phiên âm, nghĩa, nút Nghe và Chậm.',
      'Muốn ghi cả cụm (ví dụ "join me in welcoming"): nhấn giữ từ đầu, chờ rung nhẹ, rồi kéo sang từ cuối. Hoặc chạm một từ rồi bấm "← thêm" hoặc "thêm →".',
      'Chọn nhãn "Từ mới" (học nghĩa và cách dùng) hoặc "Luyện phát âm", hoặc cả hai.',
      'Có thể gõ ghi chú riêng: nghĩa theo cách hiểu của bạn, mẹo nhớ.',
      'Từ đã ghi được gạch chân ở mọi câu khác, để bạn thấy mình gặp lại nó.',
      'Câu mẫu sau mỗi lượt (ứng biến, sự cố, tự nói, Dịch, Văn phong, Trò chuyện, Khởi động) có nút "Lưu câu" để ghi cả câu vào Sổ tay, và "Hỏi AI về câu này" để hỏi vì sao nói như vậy.',
      'Thắc mắc vì sao câu dùng như vậy? Bấm "Hỏi AI: vì sao nói vậy?". Chọn câu hỏi nhanh hoặc tự gõ, ví dụ: sao không nói “we change plan”? AI trả lời bằng tiếng Việt và hỏi tiếp được. Bấm "Lưu vào Sổ tay" để giữ câu trả lời cùng từ đó.',
    ],
    tips: [
      'Nếu bạn đọc sai một từ từ 2 lần, máy sẽ hỏi có muốn thêm từ đó vào sổ không.',
      'Cuối mỗi bài có danh sách các từ bạn vừa ghi để ôn nhanh 30 giây.',
      'Hỏi AI cần một khoá miễn phí, làm một lần: Gemini (aistudio.google.com/apikey, đăng nhập Google, "Create API key") hoặc Groq (console.groq.com/keys). Dán vào là game tự nhận ra loại khoá. Khoá chỉ lưu trên máy bạn. AI có thể nhầm, câu quan trọng nên kiểm tra lại.',
    ],
    target: { tab: 'notebook' },
    keys: 'ghi chu tu moi so tu cham phien am nghia cum hoi ai vi sao ngu phap groq gemini luu cau mau',
  },

  /* ---------- Sân khấu ---------- */
  {
    id: 'home',
    group: 'stage',
    title: 'Sân khấu: chọn sự kiện và bài',
    short: 'Chạm một sự kiện trong Kịch bản chương trình, rồi chọn một bài bên dưới. Mỗi sự kiện có nhiều bài khác nhau.',
    what: 'Đây là phần chính của game: 144 bài thuộc 16 loại sự kiện, từ tiệc cưới, khai trương, ra mắt sản phẩm tới họp báo, đấu giá từ thiện, lễ trao giải.',
    steps: [
      'Dùng hàng nút lọc (Cưới, Thương hiệu và triển lãm, Hội nghị và nghi thức…) để thu gọn danh sách.',
      'Trong "Kịch bản chương trình", chạm một sự kiện để mở các bài của nó ngay bên dưới; chạm lại để đóng.',
      'Mỗi bài có hai nút: "Tập" và "Diễn". Bắt đầu bằng Tập.',
      'Học xong một bài, màn kết quả có nút "Bài tiếp" để học ngay bài kế. Bấm "Về danh sách" thì quay lại đúng sự kiện đó: bài vừa học có dấu ✓ "Vừa Tập" hoặc "Vừa Diễn", bài kế có nhãn "Bài tiếp theo".',
      'Thẻ "CUE tiếp theo" ở đầu màn hình: thanh 10 ô sáng dần theo số phút đã học hôm nay so với mục tiêu (mặc định 60 phút; chạm vào thanh để đổi 20, 30, 60, 90, 120 hoặc 180 phút), nút "Lên sóng" mở bài kế tiếp, chuỗi ngày, số phút đã nói và nút "Ôn hôm nay" khi có mục đến hạn.',
      'Phút học chỉ tính lúc bạn thật sự học: chạm, gõ, nghe giọng mẫu hoặc mở mic. Để máy đó quá 90 giây hoặc thoát ra ngoài thì không tính phần nghỉ. "Nói" là tổng thời gian mở mic.',
      'Chuỗi ngày chỉ tăng khi hôm đó bạn học thật (có điểm thưởng hoặc học từ 1 phút trở lên), không phải chỉ mở ứng dụng. Bỏ một ngày thì chuỗi về 0.',
      'Nút tròn "Học tiếp" ở giữa thanh dưới mở ngay bài kế tiếp từ bất kỳ tab nào: bài đang dở thì học tiếp bài đó.',
      'Thẻ thang nghề bên dưới cho biết cấp hiện tại, danh hiệu và tiến độ lên cấp. Mọi hoạt động đều góp điểm lên cấp: bài Sân khấu, và cả Đi tour, Chép chính tả, Nói dài, Dịch, Trò chuyện, Phản xạ nhanh, Phát âm, Ôn hôm nay, Rảnh tay, Đời sống (điểm bằng nửa số XP).',
    ],
    tips: ['Nút "Nền tối" hoặc "Nền sáng" ở góc trên đổi màu giao diện cho dịu mắt.'],
    target: { tab: 'home' },
    keys: 'poster su kien bai hoc chon bai',
  },
  {
    id: 'lesson',
    group: 'stage',
    title: 'Các kiểu lượt trong một bài',
    short: 'Mỗi bài gồm nhiều lượt: đọc theo thẻ, bắt từ, điền ô, nghe hiểu và ứng biến. Nhãn ở đầu thẻ cho biết kiểu lượt.',
    what: 'Một bài là một đoạn sự kiện: nhân vật nói với bạn, bạn đáp lại như một MC. Các lượt đi từ dễ (đọc theo câu có sẵn) tới khó (tự nghĩ câu).',
    steps: [
      'Đọc theo thẻ nhắc: đọc to câu tiếng Anh trên thẻ.',
      'Bắt từ rồi nói: nghe nhân vật, bắt được từ quan trọng rồi nói câu có từ đó.',
      'Điền ô rồi nói: câu có chỗ trống, bạn tự điền và nói cả câu.',
      'Phản xạ nghe hiểu: nghe rồi chọn hoặc nói đáp án đúng.',
      'Ứng biến tự do: không có câu mẫu, bạn tự nghĩ câu. Máy chấm theo ý.',
      'Lời nhân vật ẩn chữ để bạn luyện nghe. Bấm "Hiện chữ" nếu cần đọc; giữ ẩn chữ thì được gấp đôi XP nghe. "Nghe lại" và "Chậm" trong khung tên nhân vật phát lại lời nhân vật.',
      'Bấm nút đỏ "NÓI" ở giữa để nói. Hai bên: "Mẫu" và "Chậm" phát câu mẫu, "Tiếp" sáng lên khi đã xong lượt, "Thêm" mở "Gõ thay mic" và "Bỏ qua lượt". Dòng chữ trên nút mic cho biết bước cần làm.',
      'Ở lượt đọc thẻ, bấm "Thử không nhìn thẻ" để tự nói từ trí nhớ trước khi xem câu.',
    ],
    scoring: [
      'Lượt đọc theo thẻ chấm cộng dồn: từ đã đúng ở một lần đọc thì giữ là đúng. Phần còn sai được tách thành một cụm ngắn để bạn đọc riêng, không phải đọc lại cả câu.',
      'Một từ đọc sai từ 2 lần thì hiện nút "Luyện riêng": máy nghe từng âm của từ đó (không đoán từ như khi nghe cả câu) và chỉ ra âm còn thiếu, ví dụ "thiếu /t/ cuối từ". Luyện riêng đạt thì từ đó được tính đúng trong câu.',
      'Đọc 3 lần mà máy vẫn nghe thành dạng gốc (switch thay vì switched, guest thay vì guests), từ đó được tạm tính gần đúng (viền đứt) để bạn đi tiếp, và tự vào Sổ tay mục Luyện phát âm.',
      'Lượt điền ô và ứng biến chấm từng lần.',
      'Lượt tự nói và ứng biến còn xét ngữ pháp: thiếu "is", "to", "will", dùng "to being" thay vì "to be", sai ngôi ("he have")… thì tối đa 2 sao. Câu đảo lộn thứ tự từ hoặc sai nhiều chỗ chỉ được 1 sao. Máy hiện đoạn sai và cách sửa.',
      'Lượt tự nói chấp nhận cách nói khác mà đúng: "are going to" thay "will", "start" thay "begin", đổi chủ ngữ ("The ceremony will start…") vẫn được 3 sao. Nhưng câu sai nghĩa thì tối đa 1 sao: mất hoặc thừa "not/no/never", nói sai con số ("ten" thay "five"), hoặc câu cụt chỉ còn từ khoá ("begin ceremony five minutes"). Nói thêm nhiều từ lạc đề thì bị trừ điểm.',
      'Lượt đọc thẻ: máy nghe ra dạng gốc (switch thay vì switched, guest thay vì guests) thì từ đó chưa tính đúng và cả lượt tối đa 2 sao, tới khi bạn đọc rõ âm cuối. Đọc mất "not" thì tối đa 1 sao, vì nghĩa câu bị đảo ngược.',
      'Lần thứ hai chơi một bài, lượt đọc thẻ thành "tự nói" với gợi ý tiếng Việt. Từ lần thứ ba, không còn gợi ý: bạn phải nhớ và tự nói.',
    ],
    tips: ['Muốn rời bài giữa chừng, bấm "Rời" hai lần.'],
    keys: 'luot doc the bat tu dien o ung bien nghe hieu tu noi luyen rieng tu kho switched duoi ed',
  },
  {
    id: 'perform',
    group: 'stage',
    title: 'Tập và Diễn',
    short: 'Tập để luyện thoải mái, có gợi ý. Diễn là lên sân khấu thật: mỗi lượt một lần nói, và mới tính danh tiếng.',
    what: 'Hai cách chơi cùng một bài, giống như tổng duyệt và đêm diễn thật.',
    steps: [
      'Tập: nói lại bao nhiêu lần cũng được, có gợi ý, có câu mẫu, được bỏ qua lượt. Có 1 sự cố bất ngờ.',
      'Diễn mở sau khi bạn đã Tập bài đó ít nhất một lần.',
      'Diễn: mỗi lượt chỉ nói một lần (được thêm một lần nếu 0 sao), không gợi ý, không câu mẫu, không bỏ qua. Có 2 sự cố bất ngờ.',
    ],
    scoring: ['Chỉ Diễn mới làm thay đổi danh tiếng. Danh tiếng là trung bình số sao các buổi Diễn gần đây, và cần để mở các sự kiện lớn.'],
    keys: 'tap dien danh tieng tong duyet',
  },
  {
    id: 'show',
    group: 'stage',
    title: 'Khán giả, chuỗi và sự cố',
    short: 'Thanh khán giả lên khi bạn nói tốt. Nói tốt liên tiếp thì điểm nhân lên. Sự cố bất ngờ phải xử lý trong 10 giây.',
    what: 'Trong bài, sân khấu 3D có khán giả phản ứng theo cách bạn dẫn, để mỗi bài giống một buổi diễn thật.',
    steps: [
      'Thanh khán giả: lên khi bạn được nhiều sao, xuống khi nói kém.',
      'Chuỗi: các lượt đạt liên tiếp làm điểm diễn nhân lên. Một lượt kém làm đứt chuỗi.',
      'Sự cố bất ngờ (micro mất tiếng, khách quan trọng đến trễ, phù rể chưa tìm thấy nhẫn…): hiện giữa bài, bạn có 10 giây và một lần nói để xử lý.',
    ],
    scoring: ['Sự cố chấm theo ý: nói đúng việc cần làm (xin lỗi, trấn an, báo việc tiếp theo) là đạt, không cần đúng từng chữ.'],
    keys: 'khan gia chuoi su co bat ngo diem dien',
  },

  /* ---------- Luyện tập ---------- */
  {
    id: 'warmup',
    group: 'train',
    title: 'Ôn hôm nay',
    short: 'Một hàng ôn chung cho mọi thứ đến hạn: cụm mang về, sổ từ của bạn và từ bạn từng đọc chưa chuẩn. Nên làm đầu mỗi buổi.',
    what: 'Trước đây ba thứ này nằm ở ba nơi. Giờ chúng gộp thành một lượt ôn tối đa 20 mục, xen kẽ các loại, đúng lúc bạn sắp quên. Lịch ôn tính theo ngày thật: "ôn sau 4 ngày" là 4 ngày trên lịch.',
    steps: [
      'Cụm mang về (nhãn cam): đọc tình huống, tự nói một câu có cụm cần ôn.',
      'Sổ từ, từ mới (nhãn tím): tự đặt một câu trọn vẹn có từ đó. Sổ từ, phát âm: đọc rõ từ đó.',
      'Từ đọc chưa chuẩn (nhãn hồng): nghe mẫu rồi đọc lại từ bạn từng đọc sai trong bài.',
      'Bí quá thì bấm xem trước, nhưng lần đó sẽ tính là chưa thuộc.',
      'Ở màn chính, nút "Ôn hôm nay" hiện số mục đến hạn và mở thẳng mục này.',
    ],
    scoring: ['Chỉ lần nói đầu tiên quyết định lịch ôn. Đúng thì mục được giãn ra lâu hơn (1, 2, 4, 8, 16 ngày), sai thì hỏi lại ngày mai.', 'Có cụm hoặc có từ nhưng câu sai ngữ pháp thì tính là chưa thuộc.', 'Mỗi mục đúng ngay lần đầu được 4 XP và điểm lên cấp.'],
    tips: ['Sổ tay vẫn ôn được từng mục như cũ; hai nơi dùng chung một lịch.'],
    target: { tab: 'train', section: 'warmup' },
    keys: 'on tap cum mang ve lap lai ngat quang',
  },
  {
    id: 'handsfree',
    group: 'train',
    title: 'Rảnh tay (nghe–nói)',
    short: 'Học bằng tai 10–30 phút: nghe gợi ý tiếng Việt, tự nói to câu tiếng Anh, rồi nghe mẫu để so.',
    what: 'Theo cách học của các khoá nghe–nói cấp tốc (Pimsleur): bạn phải tự nhớ ra câu trước khi được nghe đáp án, và câu mới được gọi lại nhiều lần trong buổi, cách nhau xa dần (sau 2, 5 rồi 11 bước), đúng lúc sắp quên. Không chấm điểm, không cần bấm mic.',
    steps: [
      'Chọn nội dung: Câu MC đã học (lời dẫn trong các bài Sân khấu bạn đã học), Cụm mang về, hoặc Dịch Việt → Anh.',
      'Chọn độ dài (10, 20, 30 phút) và thời gian nghĩ (Nhanh, Vừa, Thong thả), rồi bấm "Bắt đầu nghe–nói".',
      'Câu mới: nghe gợi ý tiếng Việt, nghe mẫu tiếng Anh, nói theo hai lần.',
      'Nhớ lại: nghe gợi ý tiếng Việt, rồi trong khoảng lặng (thanh đỏ chạy) tự nói to câu tiếng Anh. Sau đó nghe mẫu để so, và nói theo.',
      '"Tạm dừng", "Nghe lại" (làm lại bước này), "Bỏ qua", "Dừng". "Đổi bộ câu khác" chọn bộ câu mới.',
    ],
    scoring: ['Không chấm. Mỗi phút luyện được 2 XP và điểm lên cấp; thời gian này cũng tính vào mục tiêu phút mỗi ngày.'],
    tips: [
      'Nói to thành tiếng, đừng nói thầm trong đầu: miệng cần quen.',
      'Giữ màn hình sáng (máy tự giữ nếu trình duyệt hỗ trợ). Khoá máy thì buổi nghe tạm dừng.',
      'Máy chưa có giọng đọc tiếng Việt thì gợi ý chỉ hiện chữ. Trên iPhone: Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói › Tiếng Việt.',
    ],
    target: { tab: 'train', section: 'handsfree' },
    keys: 'pimsleur ranh tay nghe noi khong can nhin goi y tieng viet di bo lai xe',
  },
  {
    id: 'pron',
    group: 'train',
    title: 'Phát âm',
    short: 'Luyện từng âm tiếng Anh người Việt hay sai, theo 8 nhóm và nhóm đuôi -ed. Máy nghe từng âm bạn phát ra.',
    what: 'Bài phát âm soạn riêng cho các lỗi quen thuộc của người Việt: âm cuối, /θ/ và /ð/, nguyên âm dài và ngắn, trọng âm.',
    steps: [
      'Chọn một bài trong nhóm đang mở, nghe mẫu.',
      'Bấm thu âm và đọc từ trong 2,5 giây.',
      'Xem kết quả từng âm: âm nào thiếu hoặc nghe thành âm khác.',
      'Trò chơi nghe phân biệt cặp từ (ship và sheep, switch và switched…) không cần mic.',
      'Bấm vào một nhóm đang mở trên lộ trình để chỉ luyện nhóm đó; bấm lại để trộn mọi nhóm.',
    ],
    scoring: [
      'Máy so âm bạn phát ra với phiên âm chuẩn và kiểm tra trọng âm. Bài đạt được +5 XP.',
      'Nhóm sau mở khi mọi bài của nhóm trước đạt 60%. Nhóm ★ "Đuôi -ed và cụm phụ âm cuối" luôn mở.',
    ],
    tips: [
      'Lần đầu chấm phải tải mô hình nhận âm, có thể mất một lúc.',
      'Đuôi -ed có ba cách đọc: /ɪd/ sau t, d (started); /t/ sau âm vô thanh p, k, s, sh, ch, f (switched, asked); /d/ sau các âm còn lại (arrived, planned). Không thêm "ơ" sau âm cuối.',
    ],
    target: { tab: 'train', section: 'pron' },
    keys: 'phat am am cuoi trong am ipa duoi ed cum phu am switched',
  },
  {
    id: 'rhythm',
    group: 'train',
    title: 'Nhịp',
    short: 'Luyện ngắt nghỉ: đọc một đoạn lời dẫn và ngắt đúng số nhịp để khán giả kịp theo.',
    what: 'MC nói hay không chỉ vì đúng từ, mà vì biết dừng đúng chỗ, đặc biệt trước tên người và con số.',
    steps: ['Chọn bài bằng nút số, nghe mẫu.', 'Bấm thu và đọc đoạn lời dẫn (tối đa 12 giây), ngắt ở các dấu ngắt.'],
    scoring: ['Máy đếm số quãng lặng trong bài đọc. Hiện máy mới đếm số lần ngắt, chưa kiểm tra bạn ngắt có đúng chỗ không.'],
    target: { tab: 'train', section: 'rhythm' },
    keys: 'nhip ngat nghi dung quang lang',
  },
  {
    id: 'quick',
    group: 'train',
    title: 'Phản xạ nhanh',
    short: 'Một người hỏi bạn một câu ngắn, bạn đáp ngay. Tập phản xạ cho những câu hỏi bất chợt.',
    what: 'Luyện trả lời nhanh các câu giao tiếp thường gặp, như khi khách hỏi đường hay bắt chuyện.',
    steps: ['Nghe câu hỏi.', 'Chọn đáp án đúng, hoặc nói câu trả lời.'],
    scoring: [
      'Nói đạt từ 2 sao là qua. Sau 3 lần chưa đạt, máy hiện câu mẫu.',
      'Câu hỏi mở dần theo cấp: A2 từ cấp 1, B1 từ cấp 3, B2 từ cấp 5.',
    ],
    target: { tab: 'train', section: 'quick' },
    keys: 'phan xa nhanh cau hoi ngan',
  },
  {
    id: 'talk',
    group: 'train',
    title: 'Trò chuyện',
    short: 'Nói chuyện 5 lượt với khách hàng, khán giả, ê-kíp. Không có câu để đọc: bạn tự nghĩ câu, trả lời mơ hồ sẽ bị hỏi vặn.',
    what: '30 cuộc trò chuyện rẽ nhánh, từ B1 tới C1: hỏi đáp với khán giả, phóng viên moi tin, khách VIP đến muộn, báo giá với khách hàng, phối hợp với kỹ thuật và ban nhạc.',
    steps: [
      'Dùng hàng lọc để chọn theo chức năng (Hỏi đáp, Hậu trường, Khách hàng…).',
      'Đọc mục tiêu và việc cần làm ở mỗi lượt.',
      'Nghe nhân vật, tự nghĩ và nói câu trả lời. Nhân vật sẽ phản ứng theo đúng ý bạn nói.',
    ],
    scoring: [
      'Trả lời cụ thể, đúng ý: được 2 điểm và đi tiếp. Đúng ý nhưng sai ngữ pháp: nhân vật vẫn hiểu, nhưng chỉ được 1 điểm, kèm cách sửa.',
      'Trả lời chung chung ("okay", "maybe"): nhân vật hỏi vặn lại. Trả lời đúng sau đó được 1 điểm.',
      'Máy không hiểu ý: nhân vật hỏi lại và hiện gợi ý. Sau 3 lần, cuộc trò chuyện tự đi tiếp.',
    ],
    tips: ['Đừng chỉ nói "Yes" hay "Okay". Nói kèm con số, thời gian, lý do hoặc việc bạn sẽ làm.'],
    target: { tab: 'train', section: 'talk' },
    keys: 'tro chuyen hoi thoai khach hang hau truong',
  },
  {
    id: 'long',
    group: 'train',
    title: 'Nói dài',
    short: 'Tự nói một mạch 60–90 giây theo dàn ý 6 ý, như lời mở màn hay bế mạc thật. Máy chấm ý, độ dài và tốc độ.',
    what: '12 bài độc thoại của MC: mở màn tiệc cưới, giới thiệu diễn giả, bế mạc, nâng ly, báo chậm chương trình, công bố giải, mở phiên đấu giá…',
    steps: [
      'Đọc tình huống và dàn ý 6 ý. Bí từ thì bấm "Xem cụm gợi ý".',
      'Muốn khó hơn, bật "Ẩn dàn ý trong lúc nói" (+10 XP).',
      'Bấm "Bắt đầu nói" và nói liên tục. Ý nào bạn nói tới sẽ sáng lên.',
      'Nói xong thì bấm "Dừng và chấm". Nếu mic tự ngắt giữa chừng, bấm "Nói tiếp".',
      'Xem kết quả: ý còn thiếu kèm câu mẫu, nghe được từng ý hoặc cả bài.',
    ],
    scoring: [
      '3 sao: đủ 6 ý và từ 90 từ trở lên. 2 sao: từ 4 ý. 1 sao: từ 2 ý.',
      'Tốc độ dễ nghe trên sân khấu là 100–165 từ mỗi phút. Máy còn đếm lời dẫn ("First of all", "Finally") và tiếng đệm ("um", "uh").',
      'Bài còn lỗi ngữ pháp thì tối đa 2 sao; máy liệt kê các đoạn cần sửa.',
    ],
    tips: ['Mỗi ý nói khoảng hai câu. Thay tiếng đệm bằng một quãng lặng ngắn.'],
    target: { tab: 'train', section: 'long' },
    keys: 'noi dai doc thoai mo man be mac toc do',
  },
  {
    id: 'interp',
    group: 'train',
    title: 'Dịch',
    short: 'Câu tiếng Việt của người phát biểu hiện vài giây rồi ẩn, bạn nói lại bằng tiếng Anh. Dịch đủ ý là đạt.',
    what: 'Việc thật của MC song ngữ: dịch nối tiếp cho bố cô dâu, giám đốc, chủ tịch, người phát ngôn. 8 bộ, mỗi bộ 5 câu.',
    steps: [
      'Đọc câu tiếng Việt. Câu tự ẩn sau vài giây, hoặc bấm "Nhớ rồi" để ẩn sớm.',
      'Bấm mic và nói bản dịch tiếng Anh.',
      'Xem ý nào đã đủ, ý nào còn thiếu, và một cách dịch tự nhiên.',
    ],
    scoring: [
      'Chấm theo ý, không theo từng chữ: nhiều cách dịch khác nhau đều được.',
      'Bấm "Xem lại câu gốc", hoặc dịch đủ ý nhưng sai ngữ pháp, thì câu đó tối đa 2 sao.',
    ],
    tips: ['Nghe để bắt ý chính và con số, đừng cố nhớ từng chữ.'],
    target: { tab: 'train', section: 'interp' },
    keys: 'dich noi tiep song ngu viet anh phien dich',
  },
  {
    id: 'dictate',
    group: 'train',
    title: 'Chép có trọng tâm',
    short: 'Nghe nhân vật nói một câu rồi điền vài ô trống, đúng chỗ người Việt hay nghe hụt: từ lướt, âm nối, đuôi -s/-ed, số.',
    what: 'Luyện nghe chi tiết. Câu lấy từ lời nhân vật trong các bài Sân khấu và Trò chuyện, phát bằng giọng thu sẵn của đúng nhân vật. Mỗi câu che 2–4 từ, chọn theo những chỗ khó nghe: từ nhỏ đọc lướt (to, of, have, can), âm nối ("turn it on"), đuôi -s/-ed, số và viết tắt (we\'ll, it\'s). Máy ghi lại bạn hay hụt loại nào trong Sổ lỗi nghe.',
    steps: [
      'Chọn trọng tâm: "Theo lỗi của bạn" (máy ưu tiên loại bạn hay sai nhất), một loại cụ thể, hoặc "Trộn đều". Bấm "Bắt đầu".',
      'Câu tự phát một lần. Bấm "Nghe" hoặc "Chậm" để nghe lại.',
      'Điền các ô trống. Bấm Enter để sang ô sau; ô cuối thì Enter là Kiểm tra.',
      'Xem câu đáp án tô màu: xanh đúng, vàng gần đúng, đỏ sai, xám thiếu. Chạm một từ để nghe chậm và lưu vào Sổ tay. Bấm "Câu tiếp".',
      'Xong 8 câu, xem lượt này bạn hụt loại nào và Sổ lỗi nghe tổng hợp (gồm cả phần Chép chính tả ở Đi tour).',
    ],
    scoring: [
      'Mỗi ô: đúng 1, gần đúng (gõ lệch 1 ký tự) nửa điểm, sai 0. Sai đuôi -s/-ed là sai. Số hay chữ (9 = nine), viết tắt hay đầy đủ (we\'ll = we will) đều được.',
      'Đúng hết 3 sao, từ 80% 2 sao, từ 50% 1 sao. Nghe quá 3 lần một câu thì trừ 1 sao (vẫn còn ít nhất 1 sao nếu đã đạt).',
      'Mỗi sao được 2 XP.',
    ],
    tips: [
      'Lần đầu nghe ở tốc độ thường, đoán bằng ngữ pháp: sau "have" thường là động từ đuôi -ed, sau số nhiều có -s.',
      'Sai ô nào thì đọc to cả cụm quanh ô đó vài lần: tự nói được thì sẽ nghe ra.',
    ],
    target: { tab: 'train', section: 'dictate' },
    keys: 'chep chinh ta dien o trong nghe hut tu luot am noi duoi ed s so so loi nghe dictation',
  },
  {
    id: 'retell',
    group: 'train',
    title: 'Nghe rồi kể lại',
    short: 'Nghe một đoạn khoảng một phút về chuyện đời thường, rồi tự kể lại bằng lời của bạn.',
    what: 'Luyện nghe hiểu và nói trôi chảy cùng lúc. 24 đoạn nghe thuộc 12 chủ đề đời sống (ăn uống, sức khoẻ, du lịch, mua sắm, gọi dịch vụ, nhà ở, xin việc, công sở, bạn bè, cuối tuần, quan điểm, phàn nàn): tin nhắn thoại, chuyện bạn bè kể, thông báo, ý kiến trên radio. Mỗi đoạn có 5 ý chính. Không có chữ khi nghe.',
    steps: [
      'Chọn chủ đề ở hàng chip, rồi chọn một bài.',
      'Bấm "Nghe". Có thể nghe "Chậm". Nghe tối đa 2 lần để còn giữ được 3 sao.',
      'Bấm "Bấm để kể lại" rồi kể lại bằng lời của bạn, ngôi thứ ba ("Maya said that…"). Bí thì bấm "Xem gợi ý 5 ý chính" (tên các ý bằng tiếng Việt).',
      'Bấm "Dừng và chấm". Xem ý nào còn thiếu, nghe câu mẫu của ý đó, nghe bài kể mẫu và đọc lời đoạn nghe kèm bản dịch.',
    ],
    scoring: [
      '3 sao: đủ 5 ý và từ 45 từ. 2 sao: từ 3 ý và 25 từ. 1 sao: từ 2 ý và 12 từ.',
      'Sai ngữ pháp: tối đa 2 sao. Nghe quá 2 lần: tối đa 2 sao. Bấm "Xem lời" trước khi kể: tối đa 1 sao.',
      'Lần đầu đạt mức sao mới được 6 XP mỗi sao tăng thêm; lượt nào có sao cũng được thêm 1 XP.',
    ],
    tips: [
      'Lần nghe đầu chỉ bắt khung chuyện: ai, chuyện gì, vì sao, kết quả ra sao. Lần hai mới bắt chi tiết như giờ, số, tên.',
      'Kể theo thứ tự thời gian, nối bằng "First…", "Then…", "In the end…". Chuyện đã xảy ra thì dùng thì quá khứ.',
    ],
    target: { tab: 'train', section: 'retell' },
    keys: 'nghe roi ke lai retell doi song tom tat tin nhan thoai y chinh',
  },
  {
    id: 'qa',
    group: 'train',
    title: 'Hỏi đáp nhanh',
    short: 'Nghe một câu hỏi đời thường rồi trả lời ngay 20–40 giây, như nói chuyện thật hay thi nói IELTS.',
    what: '60 câu hỏi thuộc 12 chủ đề đời sống, từ A2 đến B2: "What do you usually eat for breakfast?", "Do you prefer working alone or in a team?", "Is social media good or bad for us?". Mỗi chủ đề 5 câu; hoặc làm 5 câu trộn ngẫu nhiên.',
    steps: [
      'Chọn một chủ đề hoặc "5 câu ngẫu nhiên". Câu hỏi tự phát một lần; bấm "Nghe câu hỏi" hoặc "Chậm" để nghe lại.',
      'Chưa nghe rõ thì bấm "Hiện câu hỏi". Bí thì bấm "Xem câu mở đầu".',
      'Bấm "Bấm để trả lời", nói 20–40 giây, rồi bấm "Dừng và chấm".',
      'Xem 4 tiêu chí, lời khuyên và câu trả lời mẫu (chạm từ để lưu, "Lưu câu" để ghi cả câu). Bấm "Trả lời lại" hoặc "Câu tiếp".',
    ],
    scoring: [
      'Đúng trọng tâm, từ 22 từ và có lý do hoặc ví dụ (because, for example, especially, but…): 3 sao. Đúng trọng tâm, từ 10 từ: 2 sao. Ngắn hơn: 1 sao.',
      'Lạc trọng tâm câu hỏi: tối đa 1 sao. Dưới 4 từ: 0 sao. Sai ngữ pháp: tối đa 2 sao.',
      'Lần đầu đạt mức sao mới được 3 XP mỗi sao tăng thêm; lượt nào có sao cũng được thêm 1 XP.',
    ],
    tips: [
      'Công thức 3 bước: trả lời thẳng, giải thích vì sao, cho một ví dụ.',
      'Nhắc lại ý câu hỏi ở câu đầu ("For breakfast, I usually…") để vừa đúng trọng tâm vừa có thời gian nghĩ.',
    ],
    target: { tab: 'train', section: 'qa' },
    keys: 'hoi dap nhanh qa ielts speaking cau hoi doi song tra loi nhanh',
  },
  {
    id: 'tour-cn',
    group: 'listen',
    title: 'Đi tour Trung Quốc',
    short: 'Làm khách du lịch: hướng dẫn viên Owen dẫn bạn đi từ cổng vào qua từng điểm dừng của 20 địa danh Trung Quốc.',
    what: '20 tour, mỗi tour 9–11 phút, 6 điểm dừng, đi từ B1 lên B2: Tử Cấm Thành từ Ngọ Môn tới Ngự Hoa Viên, Vạn Lý Trường Thành Kim Sơn Lĩnh, tượng binh mã, Thiên Đàn, sông Ly, Tây Hồ, Trương Gia Giới, Hoàng Sơn, Lạc Sơn Đại Phật, vườn Tô Châu, thổ lâu Phúc Kiến, Bình Dao, Lệ Giang, Huyền Không Tự, ruộng bậc thang Nguyên Dương, hang Mạc Cao, Cửu Trại Câu, Long Môn, núi Cầu vồng Trương Dịch và Cáp Nhĩ Tân. Owen nói giọng Mỹ, giới thiệu tên từng nơi bạn đang đứng, tả những gì bạn nhìn thấy và kể chuyện ít người biết.',
    steps: [
      'Chọn một tour. Bản đồ lộ trình ở đầu màn cho biết bạn đang ở điểm dừng nào; chạm một điểm để tới đó.',
      'Bấm "Nghe thuyết minh". Không có chữ: chưa rõ thì bấm "Lùi lại", "Lặp câu", hoặc chọn tốc độ Chậm (0,85×) hay Rất chậm (0,7×).',
      'Ở mục "Hỏi hướng dẫn viên", chạm một câu hỏi để nghe khách hỏi và Owen trả lời, hoặc tự hỏi Owen bằng giọng.',
      'Trả lời 2 câu hỏi nghe hiểu của điểm dừng, rồi bấm "Đi tiếp" sang điểm sau.',
      'Muốn luyện nghe kỹ hơn thì làm "Chép chính tả" ở cuối điểm dừng: nghe từng câu thuyết minh rồi gõ lại cả câu (có gạch đếm số từ). Mỗi lượt 6 câu, lần sau tự sang bộ câu khác.',
      'Cuối lời thuyết minh có mục "Nguồn kiểm chứng" của cả tour: mọi chi tiết đều là thông tin có thật, đối chiếu với các nguồn đó. Chuyện truyền thuyết hay lời đồn thì Owen nói rõ ("legend says", "people say").',
    ],
    scoring: [
      'Câu hỏi nghe hiểu: đúng ngay 2 điểm, đúng sau khi nghe lại đoạn có đáp án 1 điểm, sai lần hai 0 điểm.',
      'Mở lời thuyết minh khi chưa trả lời xong thì điểm dừng đó tối đa 2 sao. Điểm dừng giữ số sao cao nhất.',
      'Chép chính tả: chấm từng từ, bỏ qua chữ hoa và dấu câu; viết tắt hay đầy đủ (I\'ll = I will), số hay chữ (500 = five hundred), chính tả Anh hay Mỹ (colour = color) đều được. Gõ lệch 1 ký tự là gần đúng; sai đuôi -s/-ed là sai. 95% trở lên 3 sao, 80% 2 sao, 50% 1 sao; nghe quá 3 lần một câu thì trừ 1 sao.',
      'Tự hỏi bằng giọng: lần đầu hỏi trúng một câu ở mỗi điểm dừng được +5 XP.',
    ],
    tips: [
      'Nghe một lần không dừng để bắt ý chính, rồi mới nghe lại từng đoạn.',
      'Chép lại các câu tả cảnh và câu dẫn khách hay (ở cuối tour) để dùng khi dẫn tiệc cưới, sự kiện theo chủ đề hay khi tự dẫn khách.',
    ],
    target: { tab: 'listen', section: 'tour-cn' },
    keys: 'chep chinh ta go lai cau di tour trung quoc owen huong dan vien dia danh ta canh podcast hidden corners nguon kiem chung truyen thuyet',
  },
  {
    id: 'tour',
    group: 'listen',
    title: 'Đi tour Việt Nam',
    short: 'Làm khách du lịch: hướng dẫn viên Linh thuyết minh từng chi tiết ở mỗi điểm dừng, bạn hỏi lại và trả lời câu hỏi.',
    what: '6 tour, mỗi tour 14–16 phút, 7 điểm dừng: Hồ Gươm, rối nước và phố cổ; Văn Miếu và Hồ Văn; Hội An và rừng dừa Bảy Mẫu; Đại Nội Huế và chùa Thiên Mụ; vịnh Hạ Long và trại ngọc trai; trung tâm Sài Gòn và Nhà hát Thành phố. Linh nói giọng Mỹ, tả kỹ từng thứ bạn nhìn thấy (mái ngói, bia đá, ngọn đèn…) và kể chuyện ít người biết. Cuối tour có các câu dẫn tour hay để bạn mang về dùng khi tự dẫn khách.',
    steps: [
      'Chọn một tour. Bản đồ lộ trình ở đầu màn cho biết bạn đang ở điểm dừng nào; chạm một điểm để tới đó.',
      'Bấm "Nghe thuyết minh". Không có chữ: chưa rõ thì bấm "Lùi lại", "Lặp câu", hoặc chọn tốc độ Chậm (0,85×) hay Rất chậm (0,7×).',
      'Ở mục "Hỏi hướng dẫn viên", chạm một câu hỏi để nghe khách hỏi và Linh trả lời.',
      'Hoặc bấm "Tự hỏi Linh bằng giọng" và tự đặt câu hỏi bằng tiếng Anh. Máy nhận ra ý thì Linh trả lời, kèm câu hỏi mẫu để bạn so.',
      'Trả lời 2–3 câu hỏi nghe hiểu của điểm dừng, rồi bấm "Đi tiếp" sang điểm sau.',
      'Muốn luyện nghe kỹ hơn thì làm "Chép chính tả" ở cuối điểm dừng: nghe từng câu thuyết minh rồi gõ lại cả câu (có gạch đếm số từ). Mỗi lượt 6 câu, lần sau tự sang bộ câu khác.',
      'Cuối lời thuyết minh có mục "Nguồn kiểm chứng" của cả tour. Chuyện truyền thuyết hay lời đồn thì Linh nói rõ ("the story goes", "legend says").',
    ],
    scoring: [
      'Câu hỏi nghe hiểu: đúng ngay 2 điểm, đúng sau khi nghe lại đoạn có đáp án 1 điểm, sai lần hai 0 điểm.',
      'Mở lời thuyết minh khi chưa trả lời xong thì điểm dừng đó tối đa 2 sao. Điểm dừng giữ số sao cao nhất.',
      'Chép chính tả: chấm từng từ, bỏ qua chữ hoa và dấu câu; viết tắt hay đầy đủ (I\'ll = I will), số hay chữ (500 = five hundred), chính tả Anh hay Mỹ (colour = color) đều được. Gõ lệch 1 ký tự là gần đúng; sai đuôi -s/-ed là sai. 95% trở lên 3 sao, 80% 2 sao, 50% 1 sao; nghe quá 3 lần một câu thì trừ 1 sao.',
      'Tự hỏi bằng giọng: lần đầu hỏi trúng một câu ở mỗi điểm dừng được +5 XP. Câu nói chưa có dạng câu hỏi (thiếu What, Why, Can, Is…) hoặc sai ngữ pháp thì máy vẫn trả lời nhưng nhắc bạn sửa.',
    ],
    tips: [
      'Nói câu hỏi đủ ý, ít nhất 3 từ: "Why is the bridge red?" thay vì "Why red?".',
      'Để ý cách Linh dẫn khách: "Look up.", "Mind your head.", "Take your time." Đây là những câu bạn dùng được ngay khi dẫn đoàn hay dẫn sự kiện.',
    ],
    target: { tab: 'listen', section: 'tour' },
    keys: 'chep chinh ta go lai cau di tour huong dan vien du lich viet nam ho guom van mieu hoi an hue ha long sai gon hoi dap ban do nguon kiem chung',
  },
  {
    id: 'register',
    group: 'train',
    title: 'Văn phong',
    short: 'Nói lại một câu suồng sã cho đúng tông sân khấu. Đủ ý mà còn từ sai tông thì chưa đạt.',
    what: 'Cùng một ý, nói với bạn bè khác với nói trước 300 khách. Ví dụ "Hey guys, sit down" thành "Ladies and gentlemen, please take your seats". Có một bộ làm ngược lại, cho team building.',
    steps: [
      'Đọc câu nguồn (sai tông). Câu tự ẩn sau vài giây.',
      'Nói lại ý đó cho đúng tông của sự kiện.',
      'Xem các ý đã đủ và từ sai tông còn sót.',
    ],
    scoring: ['Đủ ý mà còn từ sai tông (như "guys", "boss") thì câu tối đa 1 sao. Máy chỉ rõ từ cần bỏ.', 'Đủ ý, đúng tông nhưng sai ngữ pháp thì tối đa 2 sao.'],
    tips: ['Lời trang trọng thường dùng "please", "may I", "we kindly ask" và gọi đúng chức danh.'],
    target: { tab: 'train', section: 'register' },
    keys: 'van phong trang trong than mat tong giong',
  },
  {
    id: 'cando',
    group: 'train',
    title: 'Năng lực',
    short: 'Xem danh sách việc bạn đã làm được bằng tiếng Anh, và làm bài kiểm tra 6 câu mỗi tuần.',
    what: 'Đo tiến bộ thật: không phải số bài đã chơi, mà là những việc MC bạn đã làm được, theo các bậc A2, B1, B2.',
    steps: [
      'Xem danh sách "Tôi làm được" và mục nào còn thiếu.',
      'Mỗi tuần làm bài kiểm tra 6 câu: máy chọn từ các bài bạn đã gặp, bạn tự nói lại câu của MC.',
    ],
    scoring: ['Bài kiểm tra chấm theo các từ mang ý của câu mẫu. Kết quả trung bình được ghi lại theo tuần.'],
    target: { tab: 'train', section: 'cando' },
    keys: 'nang luc kiem tra tuan cefr tien bo',
  },

  /* ---------- Sổ tay và Nhiệm vụ ---------- */
  {
    id: 'notebook',
    group: 'more',
    title: 'Sổ tay',
    short: 'Ôn từ bạn tự ghi, từ bạn hay đọc sai và các cụm đã mở. Mục đến hạn hiện lên đầu.',
    what: 'Nơi ôn tập cá nhân. Sổ tay có ba phần: "Từ của tôi" (từ bạn chạm để ghi), "Cần luyện" (từ máy thấy bạn hay đọc sai) và "Tất cả" (toàn bộ câu mẫu của các bài, lọc theo loại sự kiện).',
    steps: [
      'Từ của tôi: từ có nhãn "Từ mới" thì bấm "Tự đặt một câu MC có từ này" và nói. Từ có nhãn "Phát âm" thì bấm "Đọc từ", hoặc "Chấm từng âm".',
      'Bấm "Chưa thuộc" để đưa từ về đầu lịch ôn, "Đổi nhãn" để sửa nhãn, "Xoá" để bỏ.',
      'Bấm "Xuất danh sách" để tải file dùng được với Excel hoặc Anki.',
    ],
    scoring: [
      'Ôn đạt thì từ lên hộp cao hơn và giãn ngày ôn: 1, 2, 4, 8, 16 ngày. Chưa thuộc thì về hộp 1, mai ôn lại.',
      'Câu tự đặt phải có từ đó, đủ dài thành một câu trọn vẹn, và không sai ngữ pháp.',
    ],
    target: { tab: 'notebook' },
    keys: 'so tay tu cua toi can luyen xuat csv anki on tu',
  },
  {
    id: 'quests',
    group: 'more',
    title: 'Nhiệm vụ và thang nghề',
    short: 'Leo 10 cấp từ Tân binh tới Ngôi sao MC. Mỗi chương nhiệm vụ cho biết việc cần làm tiếp.',
    what: 'Thang nghề cho bạn mục tiêu dài hạn. Mỗi cấp mở thêm sự kiện lớn và câu hỏi khó hơn.',
    steps: [
      'Mở Nhiệm vụ bằng nút "Nhiệm vụ" ở thẻ CUE tiếp theo trên màn chính.',
      'Xem cấp hiện tại, danh hiệu và điểm còn thiếu để lên cấp.',
      'Làm các mục tiêu trong chương nhiệm vụ đang mở; mục đã xong được đánh dấu.',
    ],
    scoring: [
      'XP từ mọi hoạt động (bài học, Trò chuyện, Nói dài, Dịch, Phát âm…) dồn vào điểm lên cấp.',
      'Danh tiếng chỉ đổi khi Diễn. Sự kiện lớn cần cả cấp và danh tiếng tối thiểu.',
    ],
    target: { tab: 'quests' },
    keys: 'nhiem vu thang nghe cap danh tieng xp',
  },
  {
    id: 'save',
    group: 'more',
    title: 'Lưu và đồng bộ tiến độ giữa nhiều máy',
    short: 'Tiến độ lưu trên máy. Bật Đồng bộ (nút ở đầu màn chính) để học tiếp trên iPhone, iPad, máy tính mà không mất gì.',
    what: 'Không bật đồng bộ thì mọi tiến độ chỉ nằm trong trình duyệt của máy này. Bật đồng bộ thì game tự lưu vào một Gist riêng trên tài khoản GitHub của bạn và tự gộp tiến độ giữa các máy.',
    steps: [
      'Ở màn chính, chạm "Đồng bộ" cạnh nút "?".',
      'Máy đầu tiên: chạm "Mở trang tạo mã GitHub", chọn No expiration, bấm Generate token, sao chép mã ghp_… rồi dán vào ô và bấm Kết nối.',
      'Máy tiếp theo: trên máy đã kết nối, mở bảng Đồng bộ, chạm "Sao chép mã cho máy khác"; dán mã đó vào bảng Đồng bộ của máy mới.',
      'Xong. Game tự đồng bộ khi mở, khi quay lại, khi chuyển tab và vài giây sau mỗi lần tiến độ đổi. Chấm xanh cạnh chữ Đồng bộ là đã đồng bộ.',
    ],
    scoring: [
      'Học trên hai máy lúc không có mạng vẫn được: lần sau có mạng, game gộp lại. Mỗi bài giữ số sao cao nhất, sổ từ cộng từ của cả hai máy, cấp lấy máy cao hơn.',
      'Tiến độ từ máy khác không chen vào giữa bài đang học: game chờ bạn xong bài hoặc chuyển tab rồi mới cập nhật.',
      'Không đồng bộ khoá AI, nền sáng/tối và tốc độ nghe; mỗi máy tự chọn.',
    ],
    tips: [
      'Trên iPhone, nên thêm game ra Màn hình chính và luôn mở từ biểu tượng đó. Mở bằng tab Safari thì Safari có thể xoá dữ liệu khi lâu không vào; đã bật đồng bộ thì vẫn lấy lại được.',
      'Giữ mã GitHub như mật khẩu. Không cần nữa thì xoá mã ở github.com/settings/tokens.',
    ],
    target: { tab: 'home' },
    keys: 'luu tien do du lieu doi may mat dong bo nhieu may ipad iphone tai khoan github gist',
  },
];

export const GUIDE_BY_ID: Record<string, GuideEntry> = Object.fromEntries(GUIDE.map((e) => [e.id, e]));

/** Bỏ dấu tiếng Việt để tìm kiếm không cần gõ dấu. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/**
 * Tìm bài hướng dẫn theo từ khoá; mọi từ trong câu tìm đều phải có mặt.
 * Bỏ dấu dễ làm trùng nhầm ("vặn" và "văn" đều thành "van"), nên bài khớp ở tiêu đề hoặc từ khoá
 * đứng trước, và cả cụm tìm phải xuất hiện liền nhau mới được xếp lên đầu.
 */
export function searchGuide(query: string): GuideEntry[] {
  const q = fold(query).trim().replace(/\s+/g, ' ');
  const words = q.split(' ').filter(Boolean);
  if (words.length === 0) return GUIDE;
  const scored: { e: GuideEntry; rank: number }[] = [];
  for (const e of GUIDE) {
    const head = fold(`${e.title} ${e.keys ?? ''}`);
    const hay = fold([e.title, e.short, e.what, ...e.steps, ...(e.scoring ?? []), ...(e.tips ?? []), e.keys ?? ''].join(' '));
    if (!words.every((w) => hay.includes(w))) continue;
    const rank = head.includes(q) ? 0 : words.every((w) => head.includes(w)) ? 1 : hay.includes(q) ? 2 : 3;
    scored.push({ e, rank });
  }
  return scored.sort((a, b) => a.rank - b.rank).map((x) => x.e);
}

/** Bài khớp thẳng tiêu đề hoặc từ khoá: trang Hướng dẫn mở sẵn những bài này khi tìm. */
export function isStrongMatch(e: GuideEntry, query: string): boolean {
  const q = fold(query).trim().replace(/\s+/g, ' ');
  return q !== '' && fold(`${e.title} ${e.keys ?? ''}`).includes(q);
}
