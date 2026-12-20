import { z } from "zod";

const MAX_PRICE = 999999.99;
const MIN_PRICE = 0.01;
const MAX_DISCOUNT_PERCENTAGE = 99.99;
const MIN_DISCOUNT_PERCENTAGE = 0;
const DEFAULT_PIX_DISCOUNT = 5;

export const priceFullSchema = z
  .number({
    error: (issue) =>
      issue.input === undefined
        ? "Preço cheio é obrigatório"
        : "Preço cheio deve ser um número",
  })
  .positive({
    message: "Preço cheio deve ser maior que zero",
  })
  .min(MIN_PRICE, {
    message: `Preço cheio deve ser no mínimo R$ ${MIN_PRICE.toFixed(2)}`,
  })
  .max(MAX_PRICE, {
    message: `Preço cheio deve ser no máximo R$ ${MAX_PRICE.toFixed(2)}`,
  })
  .multipleOf(0.01, {
    message: "Preço cheio deve ter no máximo 2 casas decimais",
  });

export const depositAmountSchema = z
  .number({
    error: (issue) =>
      issue.input === undefined
        ? "Valor de entrada é obrigatório"
        : "Valor de entrada deve ser um número",
  })
  .min(0, {
    message: "Valor de entrada não pode ser negativo",
  })
  .max(MAX_PRICE, {
    message: `Valor de entrada deve ser no máximo R$ ${MAX_PRICE.toFixed(2)}`,
  })
  .multipleOf(0.01, {
    message: "Valor de entrada deve ter no máximo 2 casas decimais",
  });

export const pixDiscountPercentageSchema = z
  .number({
    error: "Percentual de desconto deve ser um número",
  })
  .min(MIN_DISCOUNT_PERCENTAGE, {
    message: `Percentual de desconto deve ser no mínimo ${MIN_DISCOUNT_PERCENTAGE}%`,
  })
  .max(MAX_DISCOUNT_PERCENTAGE, {
    message: "Percentual de desconto deve ser menor que 100%",
  })
  .default(DEFAULT_PIX_DISCOUNT);

export const getPricingReportsSchema = z.object({
  reportType: z.enum(["collections_by_tier", "revenue_by_tier", "conversion_by_tier"], {
    error: (issue) =>
      issue.input === undefined
        ? "Tipo de relatório é obrigatório"
        : "Tipo de relatório inválido",
  }),
  dateRange: z
    .object({
      start: z.string().datetime({
        message: "Data de início deve estar no formato ISO 8601",
      }),
      end: z.string().datetime({
        message: "Data de fim deve estar no formato ISO 8601",
      }),
    })
    .optional()
    .refine(
      (data) => {
        if (!data) return true;
        return new Date(data.start) <= new Date(data.end);
      },
      {
        message: "Data de início deve ser anterior ou igual à data de fim",
        path: ["start"],
      },
    ),
});

export type GetPricingReportsInput = z.infer<typeof getPricingReportsSchema>;
