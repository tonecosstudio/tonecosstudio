import { isTonecosLocalPreviewEnabled } from "@/services/customer/tonecos-account-service";

/** Painel com dados fictícios: só no build de desenvolvimento, em localhost. */
export const isDeskExample = () =>
  import.meta.env.DEV && isTonecosLocalPreviewEnabled();
