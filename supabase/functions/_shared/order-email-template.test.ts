import { ok as assert, strictEqual as assertEquals } from "node:assert";
import { renderOrderEmail } from "./order-email-template.ts";

Deno.test("order email escapes everything that comes from the order", () => {
  const html = renderOrderEmail({
    title: "<b>Hulk</b>",
    message: 'Motivo: <img src="x" onerror="alert(1)">',
    button: "Ver & pagar",
    url: 'https://tonartstudio.com.br/minha-conta/pedidos/1?a="b"',
  });
  assert(!html.includes("<b>Hulk</b>"));
  assert(!html.includes("<img"));
  assert(html.includes("Ver &amp; pagar"));
  assertEquals(html.match(/href="https:\/\/tonartstudio\.com\.br\/minha-conta\/pedidos\/1\?a=&quot;b&quot;"/)?.length, 1);
});

Deno.test("devolução sai sem botão e com a página inteira", () => {
  const mail = { title: "Devolvemos seu pagamento", message: "R$ 5", url: "https://x.test/1" };
  const plain = renderOrderEmail({ ...mail, button: "" });
  assert(!plain.includes("x.test"));
  for (const html of [plain, renderOrderEmail({ ...mail, button: "Ver" })]) {
    for (const tag of ["table", "tr", "td"]) {
      assertEquals(html.split(`<${tag}`).length, html.split(`</${tag}>`).length);
    }
  }
});
