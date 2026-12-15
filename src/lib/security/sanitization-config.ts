/**
 * Sanitization Configuration
 * 
 * Centralized configuration for form sanitization across the application.
 * Defines field-level settings, rate limits, allowed HTML tags, and file types.
 * 
 * Requirements: 5.1, 5.3, 5.4, 5.6, 9.2
 * 
 * ## Sanitization Event Logging
 * 
 * The system automatically logs sanitization events when user input is modified.
 * This helps detect potential attack attempts and monitor security events.
 * 
 * To use logging in your forms:
 * 
 * ```typescript
 * import { sanitizeTextWithResult, logSanitizationEvent } from '@/lib/security/input-sanitizer';
 * 
 * // Sanitize input and get detailed result
 * const result = sanitizeTextWithResult(userInput);
 * 
 * // Log the event if input was modified
 * logSanitizationEvent('username', 'text', result, {
 *   formName: 'userProfileForm',
 *   userId: currentUser.id
 * });
 * 
 * // Use the sanitized value
 * setValue(result.value);
 * ```
 * 
 * Logging features:
 * - Only logs when input is actually modified (wasModified = true)
 * - Uses INFO severity for normal sanitization
 * - Uses WARNING severity when errors are detected
 * - Includes field name, sanitization type, and modifications
 * - Adds breadcrumbs for debugging in Sentry
 * - Supports additional context (form name, user ID, etc.)
 */

import type { RateLimitConfig } from './rate-limiter';

/**
 * Sanitization type for different input fields
 */
export type SanitizationType = 'text' | 'html' | 'email' | 'phone' | 'url' | 'search' | 'none';



/**
 * Rate limits for different form types
 * Requirement 9.2: Apply different rate limits for different form types
 */
export const FORM_RATE_LIMITS: Record<string, RateLimitConfig> = {
  // Profile and user management
  profileUpdate: {
    maxRequests: 10,
    windowMs: 60 * 60 * 1000, // 1 hour
    message: 'Muitas atualizações de perfil. Tente novamente em 1 hora.'
  },
  
  // Contact forms
  contactForm: {
    maxRequests: 5,
    windowMs: 60 * 60 * 1000, // 1 hour
    message: 'Muitas mensagens de contato. Tente novamente em 1 hora.'
  },
  
  // Chat and messaging
  chatMessage: {
    maxRequests: 60,
    windowMs: 60 * 1000, // 1 minute
    message: 'Muitas mensagens. Aguarde 1 minuto.'
  },
  
  groupMessage: {
    maxRequests: 30,
    windowMs: 60 * 1000, // 1 minute
    message: 'Muitas mensagens em grupo. Aguarde 1 minuto.'
  },
  
  // Search
  search: {
    maxRequests: 30,
    windowMs: 60 * 1000, // 1 minute
    message: 'Muitas buscas. Aguarde 1 minuto.'
  },
  
  // File uploads
  fileUpload: {
    maxRequests: 10,
    windowMs: 60 * 60 * 1000, // 1 hour
    message: 'Muitos uploads. Tente novamente em 1 hora.'
  },
  
  // Admin operations
  adminUserUpdate: {
    maxRequests: 50,
    windowMs: 60 * 60 * 1000, // 1 hour
    message: 'Muitas atualizações de usuário. Aguarde alguns minutos.'
  },
  
  adminProductUpdate: {
    maxRequests: 50,
    windowMs: 60 * 60 * 1000, // 1 hour
    message: 'Muitas atualizações de produto. Aguarde alguns minutos.'
  },
  
  adminOrderUpdate: {
    maxRequests: 100,
    windowMs: 60 * 60 * 1000, // 1 hour
    message: 'Muitas atualizações de pedido. Aguarde alguns minutos.'
  },
  
  adminDeliveryUpdate: {
    maxRequests: 100,
    windowMs: 60 * 60 * 1000, // 1 hour
    message: 'Muitas atualizações de entrega. Aguarde alguns minutos.'
  },
  
  // Payment operations
  paymentSubmit: {
    maxRequests: 5,
    windowMs: 60 * 1000, // 1 minute
    message: 'Muitas operações de pagamento. Aguarde 1 minuto.'
  }
};




/**
 * Allowed image file types
 * Requirement 5.4: Maintain centralized configuration for allowed file types
 */
export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif'
] as const;

/**
 * Allowed document file types
 */
export const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
] as const;






