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
          <p>Email đăng nhập, tuổi, giới tính, cân nặng, chiều cao, mục tiêu, số buổi tập, ngày tập đã chọn, mức vận động, kinh nghiệm tập luyện và các phác đồ được tạo từ những thông tin đó. Nếu bạn chủ động đồng ý dùng nhật ký dinh dưỡng, chúng tôi lưu tên món, khẩu phần, ngày ăn và ước tính calo/chất dinh dưỡng theo tài khoản. Cân nặng, mục tiêu thể hình và nhật ký khẩu phần có thể là dữ liệu liên quan đến sức khỏe.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Mục đích</h2>
          <p>Chỉ để tính toán và hiển thị phác đồ, lịch tập và nhật ký dinh dưỡng cho chính bạn. Nhật ký dinh dưỡng chỉ được lưu sau khi bạn đồng ý riêng; dữ liệu tài khoản được giới hạn bằng chính sách Row Level Security.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Trợ lý AI (khung chat)</h2>
          <p>Khi bạn dùng khung chat, tin nhắn của bạn cùng một số thông số trong phác đồ (tuổi, giới tính, cân nặng, chiều cao, mục tiêu, calo, macro, lịch tập) được gửi tới nhà cung cấp AI bên thứ ba (Google Gemini, OpenAI hoặc OpenRouter, tùy cấu hình) để tạo câu trả lời. Nếu dùng OpenRouter Free, OpenRouter tự chọn mô hình miễn phí và dữ liệu có thể được chuyển tiếp tới nhà cung cấp mô hình đó; việc xử lý/lưu giữ tuân theo chính sách của các nhà cung cấp liên quan. Chúng tôi không lưu nội dung cuộc trò chuyện trong cơ sở dữ liệu của mình. Bạn cần đồng ý trong khung chat trước khi bắt đầu và nên tránh nhập thông tin định danh hoặc bệnh án chi tiết. Trợ lý chỉ mang tính tham khảo và không thay thế bác sĩ.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Quyền của bạn</h2>
          <p>Bạn có thể xem và xuất phác đồ (PDF, CSV), xóa từng món hoặc xóa toàn bộ nhật ký dinh dưỡng và rút lại sự đồng ý trong trang Dinh dưỡng. Nút “Xóa toàn bộ dữ liệu của tôi” trong trang phác đồ xóa hồ sơ, phác đồ, nhật ký dinh dưỡng và xác nhận đồng ý đã lưu.</p>
        </section>
        <section>
          <h2 className="mb-1 font-medium text-zinc-100">Liên hệ</h2>
          <p>[Điền email liên hệ và tên đơn vị vận hành tại đây.]</p>
        </section>
      </div>
    </main>
  );
}
