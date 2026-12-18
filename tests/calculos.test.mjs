// Testes dos cálculos de dinheiro. Rodar com: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const FC = createRequire(import.meta.url)("../js/calculos.js");

const base = (x = {}) => ({
  aportado: 100000, taxa: 0.03, investimentos: [], emprestimos: [], ca: [], lanc: [], cfg: {}, ...x,
});
const emp = (x) => ({ id: "e", quem: "Ana", valor: 10000, data: "2026-10-15", pagos: {}, ...x });

test("disponível = aportado − dinheiro Patrick − emprestado", () => {
  const S = base({
    investimentos: [{ tipo: "cdb", patrick: 20000, juros: 5000 }, { tipo: "imovel", patrick: 30000, juros: 2000 }],
    emprestimos: [emp({ valor: 10000 }), emp({ valor: 5000, encerrado: true })],
  });
  const c = FC.calc(S);
  assert.equal(c.banco, 40000);
  assert.equal(c.cdb, 25000);
  assert.equal(c.imovel, 30000);
  assert.equal(c.empV, 10000);
  assert.equal(c.patrimonio, 40000 + 25000 + 32000 + 10000);
});

test("juros usam a taxa do empréstimo ou a padrão, com 2 casas", () => {
  assert.equal(FC.jur(emp({ valor: 3333 }), 0.03), 99.99);
  assert.equal(FC.jur(emp({ valor: 1000, taxa: 0.025 }), 0.03), 25);
  assert.equal(FC.jur(emp({ valor: 1000, taxa: "" }), 0.03), 30);
});

test("juros só começam no mês configurado", () => {
  const S = base();
  const e = emp({ data: "2026-10-15" });
  assert.equal(FC.dueOn(e, 2026, 11, S, "2026-12-13"), null); // dez/2026 < jan/2027
  assert.equal(FC.dueOn(e, 2027, 0, S, "2026-12-13").date, "2027-01-15");
  S.cfg.jurosDesde = "2026-11";
  assert.equal(FC.dueOn(e, 2026, 11, S, "2026-12-13").valor, 300);
});

test("dia de vencimento cai no último dia em meses curtos", () => {
  const S = base({ cfg: { jurosDesde: "2027-01" } });
  assert.equal(FC.dueOn(emp({ data: "2026-10-31" }), 2027, 1, S, "2027-01-01").date, "2027-02-28");
});

test("parcelado gera n parcelas com rótulo certo", () => {
  const l = { id: "l", tipo: "d", desc: "x", valor: 100, data: "2027-01-10", rec: "parc", parcN: 3 };
  assert.equal(FC.lancOcc(l, 2026, 11), null);
  assert.equal(FC.lancOcc(l, 2027, 0).tag, "1/3");
  assert.equal(FC.lancOcc(l, 2027, 2).tag, "3/3");
  assert.equal(FC.lancOcc(l, 2027, 3), null);
});

test("fixo respeita data final e valor alterado só naquele mês", () => {
  const l = { id: "f", tipo: "r", desc: "aluguel", valor: 1800, data: "2027-01-05", rec: "fixo", fim: "2027-03", ovr: { "2027-02": 2000 } };
  assert.equal(FC.lancOcc(l, 2027, 1).valor, 2000);
  assert.equal(FC.lancOcc(l, 2027, 2).valor, 1800);
  assert.equal(FC.lancOcc(l, 2027, 3), null);
});

test("juros do mês: previsto × recebido", () => {
  const S = base({ emprestimos: [emp({ valor: 10000, pagos: { "2027-01": 300 } }), emp({ quem: "Bia", valor: 5000 })] });
  const j = FC.jurosMes(S, "2027-01", "2027-01-20");
  assert.equal(j.previsto, 450);
  assert.equal(j.recebido, 300);
  assert.equal(j.pct, 300 / 450);
});

test("inadimplência conta só juros vencidos e não pagos", () => {
  const S = base({ emprestimos: [emp({ data: "2026-10-05" }), emp({ quem: "Bia", data: "2026-10-25", pagos: { "2027-01": 300 } })] });
  const r = FC.inadimplencia(S, "2027-02-10");
  // Ana: jan (36 dias) e fev (5 dias) atrasados; Bia pagou jan, fev vence dia 25
  assert.equal(r.n, 2);
  assert.equal(r.valor, 600);
  assert.equal(r.pessoas, 1);
  assert.equal(r.diasMedio, Math.round((36 + 5) / 2));
});

test("carteira: taxa média ponderada e concentração", () => {
  const S = base({ emprestimos: [emp({ valor: 30000 }), emp({ quem: "Bia", valor: 10000, taxa: 0.02 })] });
  const c = FC.carteira(S);
  assert.equal(c.maior, "Ana");
  assert.equal(c.concentracao, 0.75);
  assert.ok(Math.abs(c.taxaMedia - (900 + 200) / 40000) < 1e-9);
});

test("CSV usa ponto e vírgula, vírgula decimal e escapa aspas", () => {
  const t = FC.csv([["Descrição", "Valor"], ['Casa "A"; reforma', 1234.5]]);
  assert.equal(t, '﻿Descrição;Valor\r\n"Casa ""A""; reforma";1234,5');
});

test("Fatura Santander: previsão pelo máximo até o dia 05, exato a partir dele", () => {
  const m = { total: 1800, max: 5000, contas: [{ v: 700 }, { v: 300 }] };
  // antes do dia 05 do mês da fatura: o Máximo inteiro (as contas já estão dentro dele)
  assert.deepEqual(FC.santAlvo(m, "2027-01", "2026-12-20", 1500), { v: 5000, modo: "previsao", dia: "2027-01-05" });
  assert.equal(FC.santAlvo(m, "2027-01", "2027-01-04", 1500).v, 5000);
  // dia 05 em diante: valor exato da linha Patrick
  assert.deepEqual(FC.santAlvo(m, "2027-01", "2027-01-05", 1500), { v: 1500, modo: "exato", dia: "2027-01-05" });
  assert.equal(FC.santAlvo(m, "2027-01", "2027-02-10", 1500).v, 1500);
});

test("Fatura Santander: previsão nunca abaixo do Patrick, e sem máximo vale o Patrick", () => {
  const m = { total: 5600, max: 5000, contas: [{ v: 1000 }] };
  assert.equal(FC.santAlvo(m, "2027-03", "2027-02-01", 5300).v, 5300);
  // mês futuro ainda sem Total: só a previsão
  assert.equal(FC.santAlvo({ total: 0, max: 5000, contas: [{ v: 1000 }] }, "2027-03", "2027-03-10", 0).v, 5000);
  // sem Máximo: como antes
  assert.deepEqual(FC.santAlvo({ total: 900, max: 0 }, "2027-03", "2027-02-01", 900), { v: 900, modo: "exato", dia: "2027-03-05" });
  assert.equal(FC.santAlvo({ total: 0, max: 0 }, "2027-03", "2027-02-01", 0), null);
});

test("previsão: sem CDI é saldo + 12 aportes; com CDI desconta 17,5% só do lucro", () => {
  const a = FC.previsao(1000, 100, 0, 0, 12);
  assert.equal(a.liquido, 2200);
  const b = FC.previsao(10000, 0, 0.12, 0.175, 12);
  assert.equal(b.bruto, 11200);
  assert.equal(b.liquido, 11200 - 1200 * 0.175);
  const c = FC.previsao(0, 1000, 0.1365, 0.175, 12);
  assert.ok(c.liquido > 12000 && c.liquido < 12700);
});

test("aporte médio: entrada − saída nos últimos 12 meses ÷ 12, com o extrato da B3 antes da série", () => {
  const S = { serie: { "2026-12-03": [0, 98900, 0, 0, 0, 111400], "2026-12-14": [0, 100900, 0, 0, 0, 120400] } };
  const cdb = FC.aporte12(S, 1, "2026-12-14");
  const b3 = FC.B3_MOV.filter((m) => m[0] > "2025-12-14" && m[0] <= "2026-12-03").reduce((s, m) => s + m[1], 0);
  assert.equal(cdb.total, FC.r2(b3 + 2000));
  assert.equal(cdb.mes, FC.r2((b3 + 2000) / 12));
  // retirada reduz a média
  S.serie["2026-12-14"][5] = 100000;
  assert.ok(FC.aporte12(S, 5, "2026-12-14").total < FC.aporte12({ serie: { ...S.serie, "2026-12-14": [0, 0, 0, 0, 0, 120400] } }, 5, "2026-12-14").total);
  // sem extrato B3 (aportado): só a série
  assert.equal(FC.aporte12({ serie: { "2026-12-03": [239490], "2026-12-14": [246490] } }, 0, "2026-12-14").mes, FC.r2(7000 / 12));
  // depois de 12 meses o extrato sai da conta
  const S2 = { serie: { "2026-12-03": [0, 0], "2027-12-10": [0, 5000], "2027-12-20": [0, 6000] } };
  assert.equal(FC.aporte12(S2, 1, "2027-12-20").total, 6000);
});

test("AlenPay conservador: sua parte = capital não recuperado − o que falta repor", () => {
  const S = {
    alenpay: {
      repor: { orig: 50000, movs: [{ v: 2347.82 }, { v: 5000 }], fim: null },
      contratos: [
        {
          num: "AP-1",
          fluxo: "repor",
          fin: 50000,
          amort: [],
          parcelas: [
            { valor: 2347.82, pago: true, pgV: 2347.82 },
            { valor: 2347.82, pago: false },
          ],
        },
      ],
    },
  };
  assert.equal(FC.alenpayMeu(S).v, 5000); // 50000 − 2347,82 recebidos − 42652,18 que faltam
  S.alenpay.repor.fim = "2027-07-20"; // C+A quitado: tudo que falta recuperar é seu
  assert.equal(FC.alenpayMeu(S).v, 47652.18);
  S.alenpay.contratos[0].fluxo = "juros"; // outros modos não entram no Emprestado
  assert.equal(FC.alenpayMeu(S).v, 0);
});

/* ---------- fatura do cartão ---------- */
test("fatura em PDF: lê duas colunas, parcela, ignora pagamento e deixa pessoa em branco", () => {
  const L = [
    "@ PATRICK S ALENCAR - 4321 XXXX XXXX 1234",
    "15/12 IFOOD *IFOOD 45,90 01/12 NETFLIX.COM 39,90",
    "02/10 MAGAZINE LUIZA 03/10 199,90",
    "20/12 PAGAMENTO DE FATURA -1.234,56",
  ];
  const lin = FC.faturaTexto(L, "2027-01");
  assert.equal(lin.length, 3);
  const p = FC.prepararFatura(lin, [{ id: "a", desc: "MAGAZINE LUIZA", valor: 199.9, pn: 10, pa: 3 }], FC.REGRAS_PADRAO, []);
  assert.deepEqual(p.map((x) => x.data), ["2026-10-02", "2026-12-01", "2026-12-15"]); // em ordem de data
  const mg = p.find((x) => x.desc === "MAGAZINE LUIZA");
  assert.equal(mg.pa, 3);
  assert.equal(mg.pn, 10);
  assert.equal(mg.dup, true); // já estava lançada
  assert.ok(p.every((x) => x.pessoa === ""));
  assert.equal(p.find((x) => /IFOOD/.test(x.desc)).cat, "Alimentação");
});

test("fatura em CSV/Excel: acha colunas e lê parcela", () => {
  const rows = FC.csvLer("Extrato\nData;Descrição;Valor (R$)\n16/12/2026;LOJA X PARC 01/03;300,00\n17/12/2026;UBER *TRIP;-23,10\n");
  const r = FC.faturaTabela(rows, "2027-01");
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].desc, r[0].pa, r[0].pn, r[0].valor], ["LOJA X", 1, 3, 300]);
  assert.equal(r[1].valor, -23.1);
});

test("resumo do topo: próximo vencimento junta empréstimo e AlenPay", () => {
  const R = FC.resumoTopo(
    base({
      cfg: { jurosDesde: "2026-01" },
      emprestimos: [emp({ quem: "Ana", valor: 10000, data: "2026-10-20" })],
      alenpay: { clientes: [{ id: "c", nome: "Bia" }], contratos: [{ cli: "c", parcelas: [{ venc: "2026-12-25", valor: 500, juros: 80 }] }] },
    }),
    "2026-12-18",
  );
  assert.equal(R.proximo.date, "2026-12-20");
  assert.equal(R.proximo.quem, "Ana");
  assert.equal(R.jurosMes, 380);
});
