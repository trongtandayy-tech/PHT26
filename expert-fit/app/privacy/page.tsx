export const metadata = { title: 'Chính sách quyền riêng tư' };

/**
 * BẢN NHÁP — cần luật sư/DPO rà soát để phù hợp Nghị định 13/2023/NĐ-CP
 * (bảo vệ dữ liệu cá nhân) và thông tin pháp nhân thật của bạn trước khi phát hành.
 */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 text-zinc-300">
      <h1 className="mb-6 text-2xl font-semibold text-zinc-100">Chính sách quyền riêng tư</h1>
      <div className="space-y-5 text-sm leading-relaxed">
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Dữ liệu chúng tôi lưu</h2>
          <p>Email đăng nhập, tuổi, giới tính, cân nặng, chiều cao, mục tiêu, số buổi tập, mức vận động, kinh nghiệm tập luyện và các phác đồ được tạo từ những thông tin đó. Cân nặng và mục tiêu thể hình được coi là dữ liệu liên quan đến sức khỏe.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Mục đích</h2>
          <p>Chỉ để tính toán và hiển thị phác đồ cho chính bạn. Dữ liệu của mỗi người được cách ly bằng Row Level Security: người dùng khác không đọc hay sửa được.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Trợ lý AI (khung chat)</h2>
          <p>Khi bạn dùng khung chat, tin nhắn của bạn cùng một số thông số trong phác đồ (tuổi, giới tính, cân nặng, chiều cao, mục tiêu, calo, macro, lịch tập) được gửi tới nhà cung cấp AI bên thứ ba (Google Gemini hoặc OpenAI, tùy cấu hình) để tạo câu trả lời. Chúng tôi không lưu nội dung cuộc trò chuyện trong cơ sở dữ liệu của mình; thời gian lưu giữ phía nhà cung cấp AI tuân theo chính sách của họ. Bạn chỉ cần đồng ý một lần trong khung chat trước khi bắt đầu, và nên tránh nhập thông tin định danh hoặc bệnh án chi tiết. Trợ lý chỉ mang tính tham khảo và không thay thế bác sĩ.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Quyền của bạn</h2>
          <p>Bạn có thể xem và xuất dữ liệu (PDF, CSV), và xóa toàn bộ hồ sơ cùng phác đồ bằng nút “Xóa toàn bộ dữ liệu của tôi” trong trang phác đồ. Bạn có thể rút lại sự đồng ý bằng cách xóa dữ liệu.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Liên hệ</h2>
          <p>[Điền email liên hệ và tên đơn vị vận hành tại đây.]</p>
        </section>
      </div>
    </main>
  );
}
