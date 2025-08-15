import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { Resend } from "npm:resend";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

serve(async (req) => {
  if (!RESEND_API_KEY) {
    return new Response(
      JSON.stringify({ error: "RESEND_API_KEY is not set." }),
      { headers: { "Content-Type": "application/json" }, status: 500 },
    );
  }

  try {
    const resend = new Resend(RESEND_API_KEY);
    const { record } = await req.json();

    // Get the target email from the log record
    const toEmail = record.notification_email;

    if (!toEmail) {
      return new Response(
        JSON.stringify({ error: "notification_email not found in the log record." }),
        { headers: { "Content-Type": "application/json" }, status: 400 },
      );
    }

    const fromEmail = "onboarding@resend.dev";

    const { data, error } = await resend.emails.send({
      from: `Auto-Ticketing <${fromEmail}>`,
      to: [toEmail], // Use the email from the log
      subject: "🎉 예매 성공 알림!",
      html: `
        <h1>예매 성공!</h1>
        <p>자동 예매 프로그램이 좌석 확보에 성공했습니다.</p>
        <p><strong>메시지:</strong> ${record.message}</p>
        <p>지금 바로 브라우저로 돌아가서 보안문자를 입력하고 결제를 완료하세요!</p>
      `,
    });

    if (error) {
      console.error({ error });
      return new Response(JSON.stringify({ error: error.message }), {
        headers: { "Content-Type": "application/json" },
        status: 500,
      });
    }

    return new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  } catch (err) {
    return new Response(String(err?.message ?? err), { status: 500 });
  }
});