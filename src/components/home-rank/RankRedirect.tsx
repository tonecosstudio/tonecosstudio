import { Navigate, useLocation } from "react-router-dom";
import { legacyTarget } from "@/config/rank-routes";
import { PUBLIC_ROUTES } from "@/config/routes";

/** Leva um endereço do site anterior à página que ficou no lugar dele. */
export function RankRedirect() {
  const { pathname, search, hash } = useLocation();
  return (
    <Navigate
      to={legacyTarget(pathname + search + hash) ?? PUBLIC_ROUTES.homeRank}
      replace
    />
  );
}
