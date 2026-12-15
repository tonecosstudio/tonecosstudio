import DOMPurify from "dompurify";

/**
 * Sanitization utilities for user-generated content
 * Protects against XSS attacks
 * 
 * @example
 * ```typescript
 * import { sanitizeHtml, sanitizeText } from '@/lib/utils/sanitize';
 * 
 * // Sanitize HTML content
 * const safeHtml = sanitizeHtml(userInput);
 * 
 * // Sanitize plain text (strips all HTML)
 * const safeText = sanitizeText(userInput);
 * ```
 */



/**
 * Sanitizes plain text by removing all HTML tags
 * Use for content that should never contain HTML
 */
export function sanitizeText(dirty: string): string {
  if (!dirty) return "";

  return String(DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  }));
}


/**
 * Sanitizes group message content
 * Allows basic formatting but removes dangerous content
 */
export function sanitizeGroupMessage(message: string): string {
  if (!message) return "";

  return String(DOMPurify.sanitize(message, {
    ALLOWED_TAGS: ["b", "i", "em", "strong", "br"],
    ALLOWED_ATTR: [],
    ALLOW_DATA_ATTR: false,
  }));
}

/**
 * Sanitizes group name
 * Removes all HTML tags
 */
export function sanitizeGroupName(name: string): string {
  return sanitizeText(name);
}


/**
 * Sanitize filename to prevent path traversal attacks
 * 
 * @param filename - Untrusted filename string
 * @returns Safe filename without path traversal characters
 * 
 * @example
 * ```typescript
 * const userFile = '../../../etc/passwd';
 * const safe = sanitizeFilename(userFile);
 * // Result: 'passwd'
 * ```
 */
export function sanitizeFilename(filename: string): string {
  if (!filename || typeof filename !== 'string') {
    return '';
  }

  // Remove path traversal attempts
  let safe = filename.replace(/\.\./g, '');
  
  // Remove path separators
  safe = safe.replace(/[\/\\]/g, '');
  
  // Remove null bytes
  safe = safe.replace(/\0/g, '');
  
  // Remove leading/trailing dots and spaces
  safe = safe.replace(/^[\s.]+|[\s.]+$/g, '');
  
  // Limit length
  if (safe.length > 255) {
    safe = safe.substring(0, 255);
  }

  return safe;
}



/**
 * Validate and sanitize email address
 * 
 * @param email - Email address to validate
 * @returns Sanitized email or empty string if invalid
 */
export function sanitizeEmail(email: string): string {
  if (!email || typeof email !== 'string') {
    return '';
  }

  const trimmed = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  return emailRegex.test(trimmed) ? trimmed : '';
}


// Export DOMPurify instance for advanced usage
export { DOMPurify };
