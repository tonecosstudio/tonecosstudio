import { z } from "zod";

// =====================================================
// Validation Schemas for Support System
// =====================================================

// Message validation
const messageSchema = z.object({
  message: z
    .string()
    .min(1, "Mensagem não pode estar vazia")
    .max(2000, "Mensagem não pode ter mais de 2000 caracteres")
    .refine((val) => val.trim().length > 0, {
      message: "Mensagem não pode conter apenas espaços",
    }),
  is_internal: z.boolean().optional().default(false),
});


// File upload validation
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png"];
const ACCEPTED_PDF_TYPE = "application/pdf";
const ACCEPTED_FILE_TYPES = [...ACCEPTED_IMAGE_TYPES, ACCEPTED_PDF_TYPE];

const fileUploadSchema = z.object({
  file: z
    .instanceof(File)
    .refine((file) => file.size <= MAX_FILE_SIZE, {
      message: "Arquivo deve ter no máximo 5MB",
    })
    .refine((file) => ACCEPTED_FILE_TYPES.includes(file.type), {
      message: "Tipo de arquivo não suportado. Use JPEG, PNG ou PDF",
    }),
});



// Conversation validation





// Contact form validation
export const contactFormSchema = z.object({
  name: z
    .string()
    .min(2, "Nome deve ter pelo menos 2 caracteres")
    .max(100, "Nome não pode ter mais de 100 caracteres"),
  email: z.string().email("Email inválido"),
  message: z
    .string()
    .min(10, "Mensagem deve ter pelo menos 10 caracteres")
    .max(2000, "Mensagem não pode ter mais de 2000 caracteres")
    .refine((val) => val.trim().length >= 10, {
      message: "Mensagem deve ter pelo menos 10 caracteres",
    }),
});

// Quick reply validation
const quickReplySchema = z.object({
  category: z.string().min(1, "Categoria é obrigatória"),
  title: z
    .string()
    .min(1, "Título é obrigatório")
    .max(100, "Título não pode ter mais de 100 caracteres"),
  message: z
    .string()
    .min(1, "Mensagem é obrigatória")
    .max(2000, "Mensagem não pode ter mais de 2000 caracteres"),
  display_order: z.number().int().min(0).optional().default(0),
  is_active: z.boolean().optional().default(true),
});

// Reminder validation

// Production stage validation

// Search and filter validation


// Helper function to validate file
export function validateFile(file: File): {
  valid: boolean;
  error?: string;
} {
  try {
    fileUploadSchema.parse({ file });
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.issues[0]?.message ?? "Erro ao validar arquivo" };
    }
    return { valid: false, error: "Erro ao validar arquivo" };
  }
}

// Helper function to validate message
export function validateMessage(message: string): {
  valid: boolean;
  error?: string;
} {
  try {
    messageSchema.parse({ message });
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.issues[0]?.message ?? "Erro ao validar mensagem" };
    }
    return { valid: false, error: "Erro ao validar mensagem" };
  }
}

// Type exports
export type QuickReplyInput = z.infer<typeof quickReplySchema>;
