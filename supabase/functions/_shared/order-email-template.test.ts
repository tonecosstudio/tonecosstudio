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
  assertEquals(
    html.match(
      /href="https:\/\/tonartstudio\.com\.br\/minha-conta\/pedidos\/1\?a=&quot;b&quot;"/,
    )?.length,
    1,
  );
});

Deno.test("devolução sai sem botão e com a página inteira", () => {
  const mail = {
    title: "Devolvemos seu pagamento",
    message: "R$ 5",
    url: "https://x.test/1",
  };
  const plain = renderOrderEmail({ ...mail, button: "" });
  assert(!plain.includes("x.test"));
  for (const html of [plain, renderOrderEmail({ ...mail, button: "Ver" })]) {
    for (const tag of ["table", "tr", "td"]) {
      assertEquals(
        html.split(`<${tag}`).length,
        html.split(`</${tag}>`).length,
      );
    }
  }
});

Deno.test("dados do pedido entram escapados e o que está vazio some", () => {
  const html = renderOrderEmail({
    title: "Ana pagou R$ 5",
    message: "Entrou.",
    button: "Abrir",
    url: "https://x.test/painel/colecoes?assinatura=1",
    details: {
      card: {
        image: "media/mdl_a/img_b/card.webp",
        title: "<i>Hulk</i>",
        text: "Próxima peça",
      },
      progress: { done: 1, total: 2, text: "1 de 2 parcelas pagas" },
      rows: [
        ["Cliente", "<script>x</script>"],
        ["WhatsApp", null],
      ],
    },
  });
  assert(
    html.includes(
      'src="https://x.test/catalogo-api/media/mdl_a/img_b/card.webp"',
    ),
  );
  assert(
    html.includes("&lt;i&gt;Hulk") &&
      !html.includes("<i>Hulk") &&
      !html.includes("<script"),
  );
  assert(html.includes("1 de 2 parcelas pagas") && !html.includes("WhatsApp"));
  for (const tag of ["table", "tr", "td"]) {
    assertEquals(html.split(`<${tag}`).length, html.split(`</${tag}>`).length);
  }
});

Deno.test("foto de fora do catálogo não entra", () => {
  for (const image of [
    "https://evil.test/a.webp",
    "//evil.test/a.png",
    "media/../../a.webp",
    'media/a".webp',
  ]) {
    const html = renderOrderEmail({
      title: "a",
      message: "b",
      button: "",
      url: "https://x.test/",
      details: { card: { image, title: "Hulk" } },
    });
    assert(!html.includes("<img") && html.includes("Hulk"));
  }
});
